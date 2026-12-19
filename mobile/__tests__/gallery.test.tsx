import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Image, Pressable } from 'react-native';
import type { Message } from '../src/api';
import { fileData } from '../src/files';
import { Gallery } from '../src/Gallery';
import { presentation, photoSource } from '../src/photos';

jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: 'Pressable',
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, k) => String(k) }),
);
jest.mock('../src/Aurora', () => ({ Enter: 'View', useStill: () => true }));
jest.mock('../src/Scene', () => ({
  ScenePhoto: require('react').createContext(() => {}),
}));
jest.mock('../src/files', () => ({ fileData: jest.fn() }));

function photo(id: number, url?: string): Message {
  const name = '示例-' + id + '.jpg';
  return {
    id,
    replyTo: 424,
    role: 'bot',
    fileId: 'file-' + id,
    content: name,
    name,
    created: 0,
    mime: 'image/jpeg',
    surface: [
      {
        version: 'v0.9.1',
        updateComponents: {
          surfaceId: 'source',
          components: [
            { id: 'title', component: 'Text', text: '图片来源' },
            ...(url
              ? [
                  {
                    id: 'link',
                    component: 'Button',
                    action: {
                      event: { name: 'source', context: { value: url } },
                    },
                  },
                ]
              : []),
          ],
        },
      },
    ],
  };
}
const first = photo(425, 'https://example.com/post'),
  second = photo(426);
test('旧版来源卡和空框均收起，两份原图按交付顺序显示，非 HTTPS 不开放', () => {
  const rows = presentation([first, second]);
  expect(rows).toHaveLength(1);
  expect(rows[0].photos).toEqual([first, second]);
  expect(rows[0].message.content).toBe('');
  expect(rows[0].message.surface).toBeUndefined();
  expect(photoSource(first)).toBe('https://example.com/post');
  expect(photoSource(second)).toBeUndefined();
  expect(photoSource(photo(3, 'file:///test'))).toBeUndefined();
  expect(
    photoSource({ ...second, photoSource: 'https://example.org/img' }),
  ).toBe('https://example.org/img');
});
test('保留说明和真实进度。文档、会话文件与独立图注不合并', () => {
  const heading = { ...first, content: '这是两种构图' };
  const doc = { ...second, mime: 'application/pdf' };
  const listing = { ...second, content: '会话文件' };
  const rows = presentation([heading, second, doc, listing, first, heading]);
  expect(rows[0].message.content).toBe('这是两种构图');
  expect(rows[0].photos).toHaveLength(2);
  expect(rows[1]).toEqual({ message: doc });
  expect(rows[2]).toEqual({ message: listing });
  expect(rows).toHaveLength(5);
  expect(
    presentation([{ ...first, content: '取回了1张原图。' + first.name }])[0]
      .message.content,
  ).toBe('取回了1张原图。');
});
test('重新渲染不重复下载。单张失败独立重试，预览和保存使用真实原件', async () => {
  const open = jest.fn(),
    download = jest.fn();
  const fetch = jest
    .mocked(fileData)
    .mockResolvedValueOnce('AAA=')
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce('BBB=');
  const draw = () => (
    <Gallery
      items={[{ ...first }, { ...second }]}
      token="test"
      open={open}
      download={download}
    />
  );
  let tree!: Renderer.ReactTestRenderer;
  const button = (label: string) =>
    tree.root
      .findAllByType(Pressable)
      .find(x => x.props.accessibilityLabel === label)!;
  await act(async () => {
    tree = Renderer.create(draw());
  });
  await act(async () => {
    tree.update(draw());
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(tree.root.findByType(Image).props.source.uri).toBe(
    'data:image/jpeg;base64,AAA=',
  );
  await act(async () => {
    button('重试加载图片').props.onPress();
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  const images = tree.root.findAllByType(Image);
  expect(images).toHaveLength(2);
  await act(async () => {
    images[1].props.onLoad();
  });
  button('查看第1张原图').props.onPress();
  button('保存第2张原图').props.onPress();
  expect(open).toHaveBeenCalledWith(first, 'AAA=', [
    { message: first, data: 'AAA=' },
    { message: second, data: 'BBB=' },
  ]);
  expect(download).toHaveBeenCalledWith(second, 'BBB=');
  await act(async () => {
    tree.unmount();
  });
  expect(fetch.mock.calls[0][2]?.signal.aborted).toBe(true);
});
