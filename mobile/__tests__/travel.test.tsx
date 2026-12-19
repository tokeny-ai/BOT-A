import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { request } from '../src/api';
import { Pressable } from 'react-native';
import { Canvas, type CanvasBlock } from '../src/Canvas';

jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: 'Pressable',
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, key) => String(key) }),
);
jest.mock('../src/MotionText', () => ({ Answer: 'Answer' }));
jest.mock('../src/Aurora', () => ({
  Enter: 'View',
  Spectrum: 'View',
  useStill: () => true,
}));
jest.mock('../src/api', () => ({ request: jest.fn() }));

let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await act(async () => {
    tree?.unmount();
  });
});
const read = () => JSON.stringify(tree.toJSON());
const buttons = () => tree.root.findAllByType(Pressable);
test('行程所有天数都显示，语音焦点不会隐藏其他日程', async () => {
  const blocks: CanvasBlock[] = ['外滩', '豫园', '徐汇'].map((name, i) => ({
    type: 'path',
    layout: 'timeline',
    title: '第' + (i + 1) + '天',
    items: [{ name, time: '下午' }],
  }));
  const draw = (block: number) => (
    <Canvas
      token="test"
      blocks={blocks}
      choose={jest.fn()}
      spot={{ block, item: 0 }}
    />
  );
  await act(async () => {
    tree = Renderer.create(draw(1));
  });
  expect(read()).toContain('豫园');
  expect(read()).toContain('外滩');
  expect(read()).toContain('徐汇');
  await act(async () => {
    tree.update(draw(0));
  });
  expect(read()).toContain('徐汇');
  expect(read()).toContain('外滩');
});
test('所有班次和席位默认显示，仍可切换焦点并发送查询条件', async () => {
  const choose = jest.fn();
  const items = Array.from({ length: 6 }, (_, i) => ({
    name: 'C90' + i,
    from: '北京南',
    to: '天津',
    time: '18:00',
    arrival: '18:32',
    duration: '32分',
    available: true,
    status: '二等有票 · 一等余' + (i + 1) + '张',
  }));
  const query = '北京南站到天津站 2026-12-20 晚上高铁只看有票的车次';
  const blocks: CanvasBlock[] = [
    {
      type: 'list',
      layout: 'departures',
      checkedAt: '2026-12-19 17:10',
      rideDate: '2026-12-20',
      items,
    },
    { type: 'choices', items: [{ name: query, label: '只看有票' }] },
  ];
  await act(async () => {
    tree = Renderer.create(
      <Canvas
        token="test"
        blocks={blocks}
        choose={choose}
        spot={{ block: 0, item: 1 }}
      />,
    );
  });
  expect(read()).toContain('一等余2张');
  expect(read()).toContain('C905');
  await act(async () => {
    buttons()[5].props.onPress();
  });
  expect(read()).toContain('一等余6张');
  await act(async () => {
    buttons()[buttons().length - 1].props.onPress();
  });
  expect(choose).toHaveBeenCalledWith(query);
});

test('列表、网格与路线只为指定条目取图，未命中时保留说明', async () => {
  const mock = jest.mocked(request);
  mock
    .mockResolvedValueOnce({
      items: [
        {
          url: 'https://example.org/a.jpg',
          title: '实景',
          source: 'https://example.org',
        },
      ],
    })
    .mockResolvedValueOnce({ items: [] })
    .mockRejectedValueOnce(new Error('offline'));
  const blocks: CanvasBlock[] = [
    {
      type: 'list',
      items: [
        { name: '花窗', query: '园林 花窗', note: '用窗框把园景收进来' },
        { name: '只看文字' },
      ],
    },
    {
      type: 'list',
      layout: 'grid',
      items: [{ name: '山石', query: '园林 山石', note: '藏在转角' }],
    },
    {
      type: 'path',
      layout: 'timeline',
      items: [
        { name: '入口' },
        { name: '石桥', query: '园林 石桥', note: '跨过水面' },
      ],
    },
  ];
  await act(async () => {
    tree = Renderer.create(
      <Canvas token="test" blocks={blocks} choose={jest.fn()} />,
    );
  });
  expect(mock.mock.calls.map(args => args[2])).toEqual([
    { q: '园林 花窗' },
    { q: '园林 山石' },
    { q: '园林 石桥' },
  ]);
  expect(read()).toContain('https://example.org/a.jpg');
  expect(read()).toContain('藏在转角');
  expect(read()).toContain('跨过水面');
  expect(read()).toContain('只看文字');
});
