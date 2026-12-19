import { Panel, panelDirection, turns } from '../src/Stage';
import { WorkTray } from '../src/WorkTray';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import * as Keychain from 'react-native-keychain';
import App from '../App';
import { merge } from '../src/useChat';

jest.mock('react-native-get-random-values', () => ({}));
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn().mockResolvedValue(false),
  setGenericPassword: jest.fn().mockResolvedValue(true),
  resetGenericPassword: jest.fn(),
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device' },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('../src/files', () => ({}));
jest.mock('react-native-fs', () => ({}));
jest.mock('../src/components/MarkdownContent', () => ({
  MarkdownContent: 'MarkdownContent',
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, name) => String(name) }),
);

const fetchMock = jest.fn();
let tree: Renderer.ReactTestRenderer;
const result = (json: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => json,
});
const chat = result({
  items: [],
  reset: true,
  generation: 'g',
  version: 'v',
  working: false,
});
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.assign(globalThis, {
    fetch: fetchMock,
    crypto: { getRandomValues: (a: Uint8Array) => a.fill(7) },
  });
  fetchMock.mockReset();
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  jest.useRealTimers();
});
test('登录后直接打开单聊，钥匙串只保存令牌，发送失败重试沿用原请求号', async () => {
  fetchMock
    .mockResolvedValueOnce(result({ token: 'private-session' }))
    .mockResolvedValueOnce(chat)
    .mockRejectedValueOnce(new Error('lost'))
    .mockResolvedValueOnce(result({ accepted: true }));
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  const inputs = () => tree.root.findAllByType(TextInput);
  expect(inputs()).toHaveLength(2);
  const press = (label: string) =>
    tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
  await act(async () => {
    inputs()[0].props.onChangeText('owner');
    inputs()[1].props.onChangeText('example-password');
  });
  await act(async () => {
    await press('登录');
  });
  expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
    'session',
    'private-session',
    expect.any(Object),
  );
  expect(inputs()).toHaveLength(1);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '语音输入' }),
  ).toHaveLength(0);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '语音对话' }).length,
  ).toBeGreaterThan(0);
  await act(async () => {
    inputs()[0].props.onChangeText('hello');
  });
  await act(async () => {
    press('发送');
  });
  expect(inputs()[0].props.value).toBe('hello');
  await act(async () => {
    press('发送');
  });
  expect(fetchMock.mock.calls[2][1].body).toEqual(
    fetchMock.mock.calls[3][1].body,
  );
  expect(inputs()[0].props.value).toBe('');
});
test('已登录用户直接续聊，令牌失效时返回登录页', async () => {
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    password: 'access',
  });
  fetchMock
    .mockResolvedValueOnce(chat)
    .mockResolvedValueOnce(result({ error: 'expired' }, 401));
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  expect(tree.root.findAllByType(TextInput)).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(85);
  });
  expect(Keychain.resetGenericPassword).toHaveBeenCalled();
  expect(tree.root.findAllByType(TextInput)).toHaveLength(2);
});
test('上滑只收起当前面板，保留草稿，单轮也能下拉恢复，迟到的结果重新显示', async () => {
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    password: 'access',
  });
  const items = [
    { id: 1, role: 'user', created: 1, content: '整理一下' },
    { id: 2, role: 'bot', replyTo: 1, created: 2, content: '我来处理。' },
  ];
  const page = (data: typeof items, reset = false) =>
    result({
      items: data,
      reset,
      generation: 'g',
      version: 'v',
      working: false,
      more: false,
    });
  fetchMock
    .mockResolvedValueOnce(page(items, true))
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(
      page([
        { id: 3, role: 'bot', replyTo: 1, created: 3, content: '准备好了。' },
      ]),
    )
    .mockResolvedValueOnce(
      page([{ id: 4, role: 'user', created: 4, content: '接着聊' }]),
    );
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  const input = () => tree.root.findByType(TextInput);
  const panel = () => tree.root.findByType(Panel).props;
  const clear = () => panel().clearPanel();
  await act(async () => input().props.onChangeText('下一句话'));
  await act(async () => clear());
  expect(panel().clearPanel).toBeUndefined();
  expect(input().props.value).toBe('下一句话');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(90);
  });
  expect(panel().clearPanel).toBeUndefined();
  await act(async () => panel().older());
  const stream = tree.root.findAll(
    n => n.props.accessibilityLabel === '对话记录' && n.props.inverted,
  )[0];
  expect(stream.props.data[0]).toMatchObject({
    question: items[0],
    answers: [items[1]],
  });
  for (let i = 0; i < 3; i++) {
    await act(async () =>
      tree.root
        .find(
          n =>
            typeof n.props.clearPanel === 'function' &&
            Array.isArray(n.props.data),
        )
        .props.clearPanel(),
    );
    expect(panel().clearPanel).toBeUndefined();
    await act(async () => panel().older());
  }
  await act(async () =>
    tree.root.findByProps({ accessibilityLabel: '回到最新' }).props.onPress(),
  );
  expect(panel().children.props.turn.id).toBe(1);
  await act(async () => clear());
  await act(async () => {
    jest.advanceTimersByTime(90);
  });
  expect(
    panel().children.props.turn.answers.map((a: { id: number }) => a.id),
  ).toEqual([2, 3]);
  await act(async () => clear());
  await act(async () => {
    jest.advanceTimersByTime(90);
  });
  expect(panel().children.props.turn.question.content).toBe('接着聊');
  expect(fetchMock.mock.calls.every(([url]) => url.includes('/chat'))).toBe(
    true,
  );
});

test('仅在相应边缘响应纵向滑动，不接管正文阅读和图片横滑', () => {
  expect(panelDirection(2, -70, true, true)).toBe('clearPanel');
  expect(panelDirection(2, -70, false, true)).toBe('clearPanel');
  expect(panelDirection(2, 70, true, true)).toBe('older');
  expect(panelDirection(2, 70, false, true)).toBeUndefined();
  expect(panelDirection(2, -70, true, false)).toBeUndefined();
  expect(panelDirection(50, -25, true, true)).toBeUndefined();
  expect(panelDirection(1, -3, true, true)).toBeUndefined();
});

test('两个后台任务分别查看或收起，进度不占用对话输入', async () => {
  const view = jest.fn();
  const file = (id: number) => ({
    id,
    created: 1,
    role: 'bot' as const,
    fileId: 'f' + id,
    content: '',
    name: id + '.pptx',
  });
  const work = [
    {
      id: 3,
      title: '分析',
      state: 'running' as const,
      note: '核实来源',
      progress: 46,
    },
    ...[1, 2].map(id => ({
      id,
      title: '文件',
      state: 'done' as const,
      note: '',
      progress: 100,
      delivery: file(id),
    })),
  ];
  fetchMock.mockResolvedValue(result({ ok: true }));
  await act(async () => {
    tree = Renderer.create(
      <WorkTray token="user" work={work} view={view} handleError={jest.fn()} />,
    );
  });
  const close = () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '收起文件通知' })[0]
      .props.onPress();
  await act(async () => close());
  expect(view).not.toHaveBeenCalled();
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '查看1.pptx' }),
  ).toHaveLength(0);
  await act(async () =>
    tree.root.findByProps({ accessibilityLabel: '查看2.pptx' }).props.onPress(),
  );
  expect(view).toHaveBeenCalledWith(file(2));
  expect(
    fetchMock.mock.calls.map(([url, opts]) => [
      url.endsWith('/work/seen'),
      JSON.parse(opts.body).id,
    ]),
  ).toEqual([
    [true, 1],
    [true, 2],
  ]);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '收起文件通知' }),
  ).toHaveLength(0);
});

test('历史和新增消息合并后倒序去重', () => {
  const bot = { role: 'bot' as const, created: 7, content: 'hello', id: 1 };
  expect(merge([bot], [bot, { ...bot, id: 2 }]).map(m => m.id)).toEqual([2, 1]);
});

test('晚到的回答归回对应一轮，独立提醒不污染当前问题', () => {
  const messages = [
    {
      id: 6,
      replyTo: 1,
      role: 'bot' as const,
      content: '早先问题的文件',
      created: 6,
    },
    { id: 5, replyTo: 4, role: 'bot' as const, content: '新回答', created: 5 },
    { id: 4, role: 'user' as const, content: '新问题', created: 4 },
    { id: 3, role: 'bot' as const, content: '提醒', created: 3 },
    {
      id: 2,
      replyTo: 1,
      role: 'bot' as const,
      content: '早先回答',
      created: 2,
    },
    { id: 1, role: 'user' as const, content: '早先问题', created: 1 },
  ];
  const list = turns(messages);
  expect(list.map(v => v.id)).toEqual([4, 3, 1]);
  expect(list[2].answers.map(m => m.id)).toEqual([2, 6]);
  expect(list[0].answers.map(m => m.id)).toEqual([5]);
});

test('预判更新和滚动不替换长文，点开和带入草稿不会自动发送', async () => {
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    password: 'test-session',
  });
  const content = Array.from(
    { length: 16 },
    (_, i) => '### 段落 ' + i + '\n正文正文正文',
  ).join('\n\n');
  const base = {
    reset: false,
    generation: 'g',
    version: 'v',
    working: false,
    partial: '',
  };
  const question = { id: 1, created: 1, role: 'user', content: '做什么' };
  const answer = { id: 2, created: 2, role: 'bot', replyTo: 1, content };
  const ahead = {
    turnId: 1,
    title: '沟通稿',
    preview: '感谢大家出席。先来还原事实。',
  };
  fetchMock
    .mockResolvedValueOnce(
      result({
        ...base,
        reset: true,
        items: [question],
        working: true,
        activeId: 1,
      }),
    )
    .mockResolvedValueOnce(result({ ...base, version: 'v2', items: [answer] }))
    .mockResolvedValueOnce(result({ ...base, version: 'v3', ahead, items: [] }))
    .mockResolvedValueOnce(
      result({ ...base, version: 'v4', ahead, items: [] }),
    );
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  const advance = () =>
    act(async () => {
      jest.advanceTimersByTime(85);
    });
  await advance();
  const text = () => tree.root.findByProps({ content, selectable: true });
  const before = text();
  await advance();
  expect(text()).toBe(before);
  const press = (label: string) =>
    tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
  await act(async () => {
    press('查看已准备的沟通稿');
  });
  expect(
    tree.root.findAllByProps({ children: ahead.preview }).length,
  ).toBeGreaterThan(0);
  await advance();
  expect(text()).toBe(before);
  const action = tree.root.findByProps({ children: '带入输入框' });
  let button: Renderer.ReactTestInstance | null = action;
  while (button && !button.props.onPress) button = button.parent;
  await act(async () => {
    button!.props.onPress();
  });
  expect(tree.root.findByType(TextInput).props.value).toContain(ahead.preview);
  expect(fetchMock.mock.calls.every(([url]) => url.includes('/chat'))).toBe(
    true,
  );
});
