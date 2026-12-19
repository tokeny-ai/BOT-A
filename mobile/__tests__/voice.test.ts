import { VoiceSession } from '../src/voice';
import type { Message } from '../src/api';

jest.mock('../src/api', () => ({ requestId: () => 'test-id' }));
const answer: Message = {
  id: 12,
  replyTo: 11,
  created: 1,
  role: 'bot',
  content: '你好。',
};

function setup() {
  const device = {
    permission: jest.fn(async () => true),
    begin: jest.fn(async () => true),
    level: jest.fn(async () => 0),
    finish: jest.fn(async () => 'm4a'),
    play: jest.fn(async (_data: string) => true),
    stop: jest.fn(async () => true),
  };
  const send = jest.fn();
  const cb = { update: jest.fn(), commandDraft: jest.fn(), failure: jest.fn() };
  const session = new VoiceSession('token', cb, device, send);
  return { session, cb, device, send };
}
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('连续对话根据音量停顿断句，仅播报当轮回复，播放结束后重新收音', async () => {
  const { session, device, send } = setup();
  device.level
    .mockResolvedValueOnce(0.2)
    .mockResolvedValueOnce(0.1)
    .mockResolvedValueOnce(0.3);
  send
    .mockResolvedValueOnce({ text: '你好' })
    .mockResolvedValueOnce({ id: 11 })
    .mockResolvedValueOnce({ audio: 'first', more: true })
    .mockResolvedValueOnce({ audio: 'second', more: false });
  await session.listen('call');
  await jest.advanceTimersByTimeAsync(1700);
  expect(send.mock.calls.map(call => call[0])).toEqual([
    '/voice/transcribe',
    '/send',
  ]);
  expect(send.mock.calls[1][2]).toMatchObject({ voice: true });
  expect(session.state.phase).toBe('waiting');
  session.observe([{ ...answer, replyTo: 10 }]);
  expect(device.play).not.toHaveBeenCalled();
  session.observe([answer]);
  await jest.advanceTimersByTimeAsync(200);
  expect(device.play.mock.calls).toEqual([['first'], ['second']]);
  expect(device.begin).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(300);
  expect(device.begin).toHaveBeenCalledTimes(2);
  expect(session.state.phase).toBe('listening');
  session.foreground(false);
  expect(session.state.phase).toBe('idle');
  expect(device.stop).toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(46000);
  expect(device.finish).toHaveBeenCalledTimes(1);
});

test('转写期间退到后台会取消请求，迟到的结果不能触发发送', async () => {
  const { session, send } = setup();
  let resolve!: (value: object) => void;
  send.mockReturnValueOnce(
    new Promise(r => {
      resolve = r;
    }),
  );
  await session.listen('call');
  await jest.advanceTimersByTimeAsync(800);
  const pending = session.finish();
  await Promise.resolve();
  session.foreground(false);
  expect(send.mock.calls[0][3].signal.aborted).toBe(true);
  resolve({ text: '晚到的结果' });
  await pending;
  expect(send).toHaveBeenCalledTimes(1);
  expect(session.state.phase).toBe('idle');
});

test('语音中的斜杠命令始终先进入草稿，不会自动发送', async () => {
  const { session, cb, send } = setup();
  const text = '/clear';
  send.mockResolvedValueOnce({ text });
  await session.listen('call');
  await jest.advanceTimersByTimeAsync(800);
  await session.finish();
  expect(cb.commandDraft).toHaveBeenCalledWith(text);
  expect(session.state.phase).toBe('idle');
  expect(send.mock.calls.map(call => call[0])).toEqual(['/voice/transcribe']);
});

test('只自动朗读用户开启时发出的消息，结束后可以手动重播', async () => {
  const { session, send, device } = setup();
  send.mockResolvedValue({ audio: 'sample', more: false });
  session.observe([answer]);
  expect(send).not.toHaveBeenCalled();
  session.autoRead(11);
  await jest.advanceTimersByTimeAsync(100);
  session.observe([answer]);
  expect(device.play).toHaveBeenCalledTimes(1);
  expect(session.state.playingId).toBeUndefined();
  await session.read(answer);
  expect(device.play).toHaveBeenCalledTimes(2);
  expect(device.permission).not.toHaveBeenCalled();
});

test('拒绝权限和无声超时均停止等待，不上传音频', async () => {
  const { session, send, device } = setup();
  device.permission.mockResolvedValueOnce(false);
  await session.listen('call');
  expect(session.state.phase).toBe('paused');
  expect(device.begin).not.toHaveBeenCalled();
  await session.listen('call');
  await jest.advanceTimersByTimeAsync(13000);
  expect(session.state.phase).toBe('paused');
  expect(send).not.toHaveBeenCalled();
});

test('系统授权短暂暂停时保留意图，恢复前不会开启录音', async () => {
  const { session, device } = setup();
  let allow!: (value: boolean) => void;
  device.permission.mockImplementationOnce(
    () =>
      new Promise(r => {
        allow = r;
      }),
  );
  const start = session.listen('call');
  session.foreground(false);
  allow(true);
  await jest.advanceTimersByTimeAsync(120);
  expect(device.begin).not.toHaveBeenCalled();
  session.foreground(true);
  await jest.advanceTimersByTimeAsync(80);
  await start;
  expect(session.state.phase).toBe('listening');
  session.foreground(false);
  session.foreground(true);
  expect(session.state.phase).toBe('idle');
  expect(device.begin).toHaveBeenCalledTimes(1);
});

test('文字已经识别但提交失败时带原编号切回编辑，允许手动重试', async () => {
  const { session, send, cb } = setup();
  send
    .mockResolvedValueOnce({ text: '继续说吧' })
    .mockRejectedValueOnce(Error('offline'));
  await session.listen('call');
  await jest.advanceTimersByTimeAsync(600);
  await session.finish();
  expect(cb.commandDraft).toHaveBeenCalledWith('继续说吧', 'test-id');
  expect(session.state.phase).toBe('idle');
  expect(cb.failure).toHaveBeenCalledTimes(1);
});
