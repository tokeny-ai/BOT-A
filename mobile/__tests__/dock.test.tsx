import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { StyleSheet, TextInput } from 'react-native';
import { Dock } from '../src/Dock';
import { initial, type VoiceSession } from '../src/voice';
jest.mock('../src/api', () => ({ requestId: () => 'test-id' }));
jest.mock('../src/Aurora', () => ({
  Enter: 'Enter',
  Jewel: 'Jewel',
  Ribbon: 'Ribbon',
  Spectrum: 'Spectrum',
}));
jest.mock('../src/MotionText', () => ({ chunks: (text: string) => [text] }));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, k) => String(k) }),
);
jest.mock(
  'react-native-svg',
  () => new Proxy({}, { get: (_, k) => String(k) }),
);
test('文字和语音共用等高外框，声波在字下方，转写更新时不会撑高输入栏', async () => {
  let tree!: Renderer.ReactTestRenderer;
  const render = (call: boolean) => (
    <Dock
      session={{} as VoiceSession}
      input={React.createRef<TextInput>()}
      draft=""
      change={jest.fn()}
      ready={false}
      busy={false}
      stopping={false}
      send={jest.fn()}
      attach={jest.fn()}
      begin={jest.fn()}
      voice={
        call
          ? {
              ...initial,
              mode: 'call',
              phase: 'listening',
              stable: '前半句',
              draft: '转写中',
            }
          : initial
      }
    />
  );
  await act(async () => {
    tree = Renderer.create(render(false));
  });
  const shell = () =>
    StyleSheet.flatten(
      (tree.toJSON() as Renderer.ReactTestRendererJSON).props.style,
    );
  const row = () =>
    tree.root.findAll(n => String(n.type) === 'Enter')[0].props.style;
  const textRow = row(),
    textShell = shell();
  expect(textShell.minHeight).toBe(64);
  await act(async () => {
    tree.update(render(true));
  });
  expect(shell()).toEqual(textShell);
  expect(row()).toEqual(textRow);
  const ribbon = tree.root.find(n => String(n.type) === 'Ribbon');
  const background = StyleSheet.flatten(ribbon.parent!.props.style);
  expect(background.position).toBe('absolute');
  expect(background.opacity).toBeLessThan(0.3);
  expect(JSON.stringify(tree.toJSON())).toContain('转写中');
  await act(async () => {
    tree.unmount();
  });
});
