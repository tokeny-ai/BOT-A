import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Linking, Pressable } from 'react-native';
import { Buffer } from 'buffer';
import { FilePreview } from '../src/FilePreview';
import { fitImage } from '../src/Preview';
import { fileData, saveFile } from '../src/files';
import type { Message } from '../src/api';
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: 'Pressable',
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('../src/api', () => ({ requestId: () => 'test-preview' }));
jest.mock('../src/Aurora', () => ({
  Atmosphere: 'Atmosphere',
  Enter: 'View',
  Jewel: 'Jewel',
  useStill: () => true,
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, name) => String(name) }),
);
jest.mock('../src/files', () => ({ fileData: jest.fn(), saveFile: jest.fn() }));
jest.mock('react-native-fs', () => ({}));
jest.mock('../src/components/MarkdownContent', () => ({
  MarkdownContent: 'MarkdownContent',
}));

const photo = (id: number): Message => ({
  id,
  role: 'bot',
  name: '图片-' + id + '.jpg',
  fileId: 'test-' + id,
  created: 1,
  content: '',
  mime: 'image/jpeg',
  size: 300,
  photoSource: 'https://example.com/' + id,
});
let tree: Renderer.ReactTestRenderer;
const button = (label: string) =>
  tree.root
    .findAllByType(Pressable)
    .find(x => x.props.accessibilityLabel === label)!;
const tap = (label: string) =>
  act(async () => {
    await button(label).props.onPress();
  });
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
test('相册从点按的原图打开。切换会复位缩放，保存和来源跟随当前图片', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const a = photo(1),
    b = photo(2);
  const close = jest.fn();
  const album = [
    { message: a, data: 'AAAA' },
    { message: b, data: 'BBBB' },
  ];
  await act(async () => {
    tree = Renderer.create(
      <FilePreview
        target={{ item: b, message: b, album }}
        token="test"
        close={close}
      />,
    );
  });
  expect(button('下一页').props.disabled).toBe(true);
  await tap('切换缩放');
  expect(button('切换缩放').props.accessibilityState.expanded).toBe(true);
  await tap('打开图片来源');
  expect(open).toHaveBeenCalledWith(b.photoSource);
  await tap('上一页');
  expect(button('切换缩放').props.accessibilityState.expanded).toBe(false);
  expect(button('上一页').props.disabled).toBe(true);
  await tap('保存原件');
  expect(saveFile).toHaveBeenCalledWith('test', a, 'AAAA');
  expect(fileData).not.toHaveBeenCalled();
  await tap('打开图片来源');
  expect(open).toHaveBeenLastCalledWith(a.photoSource);
  await tap('关闭预览');
  expect(close).toHaveBeenCalledTimes(1);
});
test('下载失败时可在原位重试，文件名与正文保留，纯文本没有缩放工具', async () => {
  const m = {
    ...photo(3),
    name: '测试.txt',
    mime: 'text/plain',
    photoSource: undefined,
  };
  const data = Buffer.from('正文示例').toString('base64');
  jest
    .mocked(fileData)
    .mockRejectedValueOnce(Error('暂时断网'))
    .mockResolvedValueOnce(data);
  await act(async () => {
    tree = Renderer.create(
      <FilePreview
        target={{ item: m, message: m }}
        token="test"
        close={jest.fn()}
      />,
    );
  });
  expect(JSON.stringify(tree.toJSON())).toContain('暂时断网');
  await tap('重新加载');
  expect(JSON.stringify(tree.toJSON())).toContain('正文示例');
  expect(button('切换缩放')).toBeUndefined();
  expect(button('打开图片来源')).toBeUndefined();
  expect(fileData).toHaveBeenCalledTimes(2);
});
test('全景照片、竖版长图和文档均等比完整显示', () => {
  for (const ratio of [5, 0.23, 1.4, 0.73]) {
    const image = fitImage(352, 625, ratio, false);
    expect(image.width / image.height).toBeCloseTo(ratio);
    expect(image.width).toBeLessThanOrEqual(352);
    expect(image.height).toBeLessThanOrEqual(625);
    expect(fitImage(352, 625, ratio, true).width).toBeGreaterThan(image.width);
  }
});
