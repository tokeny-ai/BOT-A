import { DeviceEventEmitter, NativeModules } from 'react-native';

const device = {
  resumeInput: jest.fn(async () => true),
  realtimeBegin: jest.fn(async () => true),
  silence: jest.fn(async () => true),
  enqueue: jest.fn(async (_s: string) => true),
  drain: jest.fn(async () => true),
};
NativeModules.PersonalVoice = device;
const { LiveRound } =
  jest.requireActual<typeof import('../src/live')>('../src/live');
const connections: Socket[] = [];
class Socket {
  readyState = 1;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  send = jest.fn();
  close = jest.fn();
  constructor() {
    connections.unshift(this);
  }
  receive(type: string, extra: object = {}) {
    this.onmessage?.({ data: JSON.stringify({ type, ...extra }) });
  }
}
const original = globalThis.WebSocket;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  globalThis.WebSocket = Socket as unknown as typeof WebSocket;
});
afterEach(() => {
  globalThis.WebSocket = original;
  jest.clearAllTimers();
  jest.useRealTimers();
});
function start(parent?: number) {
  const handlers = {
    interrupt: jest.fn(),
    anchor: jest.fn(),
    position: jest.fn(),
    listening: jest.fn(),
    meter: jest.fn(),
    thinking: jest.fn(),
    partial: jest.fn(),
    transcript: jest.fn(),
    task: jest.fn(),
    reply: jest.fn(),
    speaking: jest.fn(),
    draft: jest.fn(),
    recover: jest.fn(),
    read: jest.fn(),
    done: jest.fn(),
    unavailable: jest.fn(),
    pause: jest.fn(),
  };
  const live = new LiveRound(
    'token',
    handlers,
    parent ? { parent, interrupted: true, resume: true } : undefined,
  );
  return { live, handlers };
}
test('播报期间不上传麦克风，语音打断后的会话先续接上轮再送录音', async () => {
  const first = start();
  connections[0].receive('ready');
  await jest.advanceTimersByTimeAsync(10);
  connections[0].receive('reply', { id: 51, text: '第一句。第二句。' });
  connections[0].receive('audio', { data: 'AAAA' });
  await jest.advanceTimersByTimeAsync(80);
  DeviceEventEmitter.emit('botAudioFrame', { position: 64, level: 0.1 });
  DeviceEventEmitter.emit('botAudioFrame', { data: 'echo', level: 0.4 });
  expect(first.handlers.anchor).toHaveBeenCalledWith(51);
  expect(first.handlers.position).toHaveBeenCalledWith(64, 0);
  expect(connections[0].send).not.toHaveBeenCalled();
  DeviceEventEmitter.emit('botAudioFrame', { barge: true });
  expect(first.handlers.interrupt).toHaveBeenCalledTimes(1);
  first.live.close();
  const second = start(51);
  DeviceEventEmitter.emit('botAudioFrame', { data: 'early' });
  expect(connections[0].send).not.toHaveBeenCalled();
  connections[0].receive('ready');
  await jest.advanceTimersByTimeAsync(10);
  expect(device.resumeInput).toHaveBeenCalledTimes(1);
  DeviceEventEmitter.emit('botAudioFrame', { data: 'voice', level: 0.4 });
  expect(connections[0].send.mock.calls.map(([v]) => JSON.parse(v))).toEqual([
    { type: 'context', parent: 51, interrupted: true },
    { type: 'audio', data: 'voice' },
  ]);
  second.live.close();
});
test('实时对话先收音，停顿后停止上传，主模型接手后顺序播放并等待音频播完', async () => {
  const { handlers, live } = start();
  connections[0].receive('ready');
  await jest.advanceTimersByTimeAsync(10);
  DeviceEventEmitter.emit('botAudioFrame', { data: 'sample1', level: 0.2 });
  connections[0].receive('detected');
  connections[0].receive('thinking');
  DeviceEventEmitter.emit('botAudioFrame', { data: 'sample2', level: 0.2 });
  expect(connections[0].send).toHaveBeenCalledTimes(1);
  expect(device.silence).toHaveBeenCalled();
  connections[0].receive('transcript', { text: '提醒我喝水' });
  connections[0].receive('delegated', { id: 21 });
  expect(handlers.task).toHaveBeenCalledWith(21);
  connections[0].receive('audio', { data: 'one' });
  connections[0].receive('audio', { data: 'two' });
  connections[0].receive('done');
  connections[0].onclose?.();
  await jest.advanceTimersByTimeAsync(100);
  expect(device.enqueue.mock.calls).toEqual([['one'], ['two']]);
  expect(device.drain).toHaveBeenCalledTimes(1);
  expect(handlers.done).toHaveBeenCalledTimes(1);
  expect(handlers.unavailable).not.toHaveBeenCalled();
  live.close();
});
test('交接后断线只读取已存在的答复，挂断后不再上传或回调', async () => {
  const { handlers, live } = start();
  connections[0].receive('ready');
  await jest.advanceTimersByTimeAsync(20);
  connections[0].receive('delegated', { id: 11 });
  connections[0].onclose?.();
  expect(handlers.read).toHaveBeenCalledWith(11);
  live.close();
  DeviceEventEmitter.emit('botAudioFrame', { data: 'ignored', level: 0.5 });
  connections[0].receive('audio', { data: 'ignored' });
  expect(connections[0].send).not.toHaveBeenCalled();
  expect(device.enqueue).not.toHaveBeenCalled();
});

test('临时转录会替换，完成后只提交一次，打断后旧事件不能回流', () => {
  const { live, handlers } = start();
  const peer = connections[0];
  peer.receive('partial', { stable: '厦门', draft: '完' });
  peer.receive('partial', { stable: '厦门', draft: '玩' });
  expect(handlers.partial).toHaveBeenLastCalledWith('厦门', '玩');
  expect(handlers.task).not.toHaveBeenCalled();
  peer.receive('transcript', { text: '厦门玩什么' });
  peer.receive('delegated', { id: 10 });
  peer.receive('reply', { text: '去海边吧', focus: '海边', id: 10 });
  expect(handlers.reply).toHaveBeenCalledWith('去海边吧', '海边');
  live.close();
  peer.receive('partial', { stable: '不再显示' });
  expect(handlers.partial).toHaveBeenCalledTimes(2);
  expect(handlers.task).toHaveBeenCalledTimes(1);
});

test('同轮讲解和画面一起到达，丢弃迟到的上一轮和关闭后的回复', () => {
  const { live, handlers } = start();
  const peer = connections[0];
  peer.receive('delegated', { id: 21 });
  const screen = {
    id: 22,
    role: 'bot',
    replyTo: 21,
    content: '逐小时降雨',
    spot: { block: 1, item: 3 },
  };
  const packet = { id: 21, text: '出门记得带伞。', focus: '21:00', screen };
  peer.receive('reply', { ...packet, id: 19 });
  expect(handlers.reply).not.toHaveBeenCalled();
  peer.receive('reply', packet);
  expect(handlers.reply).toHaveBeenCalledWith(
    packet.text,
    packet.focus,
    screen,
  );
  live.close();
  peer.receive('reply', packet);
  expect(handlers.reply).toHaveBeenCalledTimes(1);
});

test('孤立噪音被忽略后关闭旧连接，继续听下一句，不提交转录', () => {
  const { handlers } = start();
  connections[0].receive('ignored');
  connections[0].receive('transcript', { text: '嗯' });
  expect(handlers.done).toHaveBeenCalledTimes(1);
  expect(handlers.pause).not.toHaveBeenCalled();
  expect(handlers.transcript).not.toHaveBeenCalled();
  expect(connections[0].close).toHaveBeenCalled();
});

test('最终转写已返回但回执丢失，用同一个请求编号恢复一次，不回放后续中间稿', async () => {
  const { handlers } = start();
  const peer = connections[0];
  peer.receive('ready');
  await jest.advanceTimersByTimeAsync(5);
  peer.receive('partial', { stable: '看一下', draft: '广' });
  peer.receive('transcript', { text: '看一下广州', requestId: 'voice-1' });
  peer.receive('transcript', { text: '错误重复', requestId: 'voice-2' });
  peer.receive('partial', { stable: '迟到的' });
  peer.onclose?.();
  await jest.advanceTimersByTimeAsync(9000);
  expect(handlers.partial).toHaveBeenCalledTimes(1);
  expect(handlers.transcript).toHaveBeenCalledTimes(1);
  expect(handlers.recover).toHaveBeenCalledTimes(1);
  expect(handlers.recover).toHaveBeenCalledWith('看一下广州', 'voice-1');
  expect(handlers.read).not.toHaveBeenCalled();
});
test('卡在转写后等待交接也能恢复，已收到交接编号时不再补发', async () => {
  const { handlers } = start();
  connections[0].receive('transcript', { text: '继续', requestId: 'voice-1' });
  await jest.advanceTimersByTimeAsync(8010);
  expect(handlers.recover).toHaveBeenCalledWith('继续', 'voice-1');
  const next = start();
  const peer = connections[0];
  peer.receive('transcript', { text: '继续', requestId: 'voice-2' });
  peer.receive('delegated', { id: 12 });
  peer.receive('delegated', { id: 12 });
  peer.onclose?.();
  expect(next.handlers.task).toHaveBeenCalledTimes(1);
  expect(next.handlers.read).toHaveBeenCalledWith(12);
  expect(next.handlers.recover).not.toHaveBeenCalled();
});
test('只有中间稿就未完成，保留可编辑文本，不自动创建发送编号', () => {
  const { handlers } = start();
  const peer = connections[0];
  peer.receive('partial', { stable: '查一下', draft: '天气' });
  peer.receive('silent');
  expect(handlers.recover).toHaveBeenCalledWith('查一下天气');
  expect(handlers.task).not.toHaveBeenCalled();
  expect(handlers.transcript).not.toHaveBeenCalled();
});
test('手动挂断不触发补发', async () => {
  const { handlers, live } = start();
  connections[0].receive('transcript', {
    text: '查一下',
    requestId: 'voice-3',
  });
  live.close();
  await jest.advanceTimersByTimeAsync(9000);
  expect(handlers.recover).not.toHaveBeenCalled();
});
