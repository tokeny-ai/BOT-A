import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Linking, Pressable, Text } from 'react-native';
import { type SurfaceMessage, Surface } from '../src/Surface';
import { History, turns } from '../src/Stage';
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: 'Pressable',
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, name) => String(name) }),
);
jest.mock('../src/Aurora', () => ({ Enter: 'View', useStill: () => true }));
jest.mock('../src/Canvas', () => ({ Canvas: 'Canvas' }));
jest.mock('../src/FilesView', () => ({ FileCard: 'FileCard' }));
jest.mock('../src/Gallery', () => ({ Gallery: 'Gallery' }));
jest.mock('../src/Glow', () => ({ Glow: 'Glow' }));
jest.mock('../src/MotionText', () => ({ Answer: 'Answer', Ink: 'View' }));
jest.mock('../src/Place', () => ({ PlaceActions: 'PlaceActions' }));

test('来源只占一行，展开后仍能打开原网址，正文和操作卡不收起', async () => {
  const url = 'https://example.com/post';
  const messages: SurfaceMessage[] = [
    { version: 'v0.9.1', createSurface: { surfaceId: 's', catalogId: 'test' } },
    {
      version: 'v0.9.1',
      updateComponents: {
        surfaceId: 's',
        components: [
          { id: 'root', component: 'Card', child: 'col' },
          { id: 'col', component: 'Column', children: ['heading', 'source'] },
          { id: 'heading', component: 'Text', text: '来源', variant: 'h3' },
          { id: 'label', component: 'Text', text: '示例链接' },
          {
            id: 'source',
            component: 'Button',
            child: 'label',
            action: { event: { name: 'source', context: { value: url } } },
          },
        ],
      },
    },
  ];
  const choose = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  const draw = () => <Surface messages={messages} choose={choose} />;
  await act(async () => {
    tree = Renderer.create(draw());
  });
  const read = () => JSON.stringify(tree.toJSON());
  expect(read()).not.toContain('示例链接');
  await act(async () => tree.root.findByType(Pressable).props.onPress());
  expect(read()).toContain('示例链接');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  tree.root.findByProps({ accessibilityRole: 'link' }).props.onPress();
  expect(open).toHaveBeenCalledWith(url);
  open.mockRestore();
  const nodes = messages[1].updateComponents!.components;
  nodes[1].children!.push('body');
  nodes.push({ id: 'body', component: 'Text', text: '不能丢的正文' });
  await act(async () => tree.update(draw()));
  expect(read()).toContain('不能丢的正文');
  await act(async () => tree.unmount());
});
test('连续历史保留同轮多条回复、文件，滚动到末尾继续读取', async () => {
  const data = turns([
    {
      id: 4,
      replyTo: 1,
      content: '稍后交付',
      role: 'bot',
      created: 4,
      fileId: 'ppt',
    },
    { id: 3, content: '再问一个', role: 'user', created: 3 },
    { id: 2, replyTo: 1, content: '我去处理', role: 'bot', created: 2 },
    { id: 1, content: '第一个问题', role: 'user', created: 1 },
  ]);
  const older = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <History
        clearPanel={jest.fn()}
        data={data}
        activeId={3}
        partial="准备中"
        choose={jest.fn()}
        open={jest.fn()}
        download={jest.fn()}
        token="test"
        loading={false}
        older={older}
        more
      />,
    );
  });
  expect(data[1].answers.map(m => m.id)).toEqual([2, 4]);
  const list = tree.root.findAll(
    n => n.props.accessibilityLabel === '对话记录' && n.props.inverted,
  )[0];
  expect(list.props.data.map((t: { id: number }) => t.id)).toEqual([3, 1]);
  list.props.onEndReached();
  expect(older).toHaveBeenCalled();
  const visible = tree.root
    .findAllByType(Text)
    .map(n => n.props.children)
    .join('');
  expect(visible).toContain('第一个问题');
  expect(visible).toContain('再问一个');
  expect(visible).toContain('稍后交付');
  await act(async () => tree.unmount());
});
