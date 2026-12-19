import { sceneFor } from '../src/Scene';
import { landmarks, mapSearch, mapTiles, panCenter } from '../src/Place';
import { turns } from '../src/Stage';
import type { Message } from '../src/api';
import type { CanvasBlock } from '../src/Canvas';
jest.mock('../src/files', () => ({ fileData: jest.fn() }));

test('图片背景只引用这轮真实的原件', () => {
  const file = {
    role: 'bot' as const,
    id: 18,
    replyTo: 17,
    fileId: 'photo-original',
    content: '',
    mime: 'image/jpeg',
    created: 0,
  };
  expect(sceneFor(turns([file])[0]).query).toBe('photo-original');
  expect(
    sceneFor(turns([{ ...file, mime: 'application/pdf' }])[0]).query,
  ).toBeUndefined();
});

function turn(b: CanvasBlock) {
  return {
    id: 1,
    answers: [
      { id: 2, created: 1, role: 'bot' as const, content: '结果', canvas: [b] },
    ],
  };
}
test('天气由实况决定，城市沿用展示图，地点去重且只拼接编码后的搜索词', () => {
  expect(
    sceneFor(turn({ type: 'bars', weather: 'snow', mood: 'forest' })).mood,
  ).toBe('snow');
  const trip = turn({
    type: 'path',
    items: [
      { name: '博物馆', query: '公共地标', place: '市博物馆' },
      { name: '地铁站', place: '市博物馆' },
      { name: '不对外发送' },
    ],
  });
  expect(sceneFor(trip).query).toBe('公共地标');
  expect(landmarks(trip)).toEqual(['市博物馆']);
  expect(mapSearch('a&b')).toContain('keyword=a%26b&');
  expect(sceneFor()).toEqual({
    mood: undefined,
    weather: undefined,
    query: undefined,
  });
});
test('后台文件不会挤掉正在回答的新问题', () => {
  const m = (id: number, role: Message['role'], replyTo?: number): Message => ({
    id,
    role,
    replyTo,
    created: id,
    content: '内容',
  });
  const history = turns([
    { ...m(5, 'bot', 1), fileId: 'deck' },
    m(4, 'bot', 3),
    m(3, 'user'),
    m(2, 'bot', 1),
    m(1, 'user'),
  ]);
  expect(history.map(t => t.id)).toEqual([3, 1]);
  expect(history[1].answers[1].fileId).toBe('deck');
});

jest.mock('lucide-react-native', () => ({}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'View' }));
jest.mock('../src/FilesView', () => ({}));
jest.mock('../src/Surface', () => ({}));
jest.mock('../src/Glow', () => ({}));
jest.mock('../src/Canvas', () => ({}));
jest.mock('../src/MotionText', () => ({}));

jest.mock('react-native-fs', () => ({}));
test('仅加载视口内地图，国际日期变更线两侧索引有效', () => {
  const tiles = mapTiles(
    { lat: 31.23, lng: 179.999, name: '地标' },
    331,
    450,
    14,
  );
  expect(tiles.length).toBeGreaterThan(0);
  expect(
    tiles.every(
      t =>
        t.x >= 0 &&
        t.x < 2 ** 14 &&
        t.left < 331 &&
        t.left + 256 > 0 &&
        t.top < 450 &&
        t.top + 256 > 0,
    ),
  ).toBe(true);
  expect(mapTiles({ lat: 90, lng: 100, name: '位置' }, 100, 300, 14)).toEqual(
    [],
  );
});

test('地图拖动后坐标可复原，不修改地标原坐标', () => {
  const p = { lat: 31.23, lng: 121.47, name: '公园' };
  const center = panCenter(p, 155, 0, 14);
  expect(center.lng).toBeLessThan(p.lng);
  const original = panCenter(center, -155, 0, 14);
  expect(original.lng).toBeCloseTo(p.lng, 6);
  expect(original.lat).toBeCloseTo(p.lat, 6);
});
