import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Animated,
  type GestureResponderEvent,
  Linking,
  Modal,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  Image,
} from 'react-native';
import { MapPin, Navigation, X, LocateFixed } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Turn } from './Stage';
import { makeStyles, useColors } from './theme';
import { Enter } from './Aurora';

import RNFS from 'react-native-fs';
type Marker = { lat: number; lng: number; name: string };
export function locate(choose: (value: string) => void, question = '') {
  const settings = () =>
    Alert.alert(
      '需要位置权限',
      '在应用设置里允许 BOT-A 使用位置。只授权大致位置也可以。',
      [
        { text: '取消', style: 'cancel' },
        { text: '应用设置', onPress: () => Linking.openSettings() },
      ],
    );
  const lookup = async (precise = false) => {
    if (Platform.OS !== 'android' || !NativeModules.PersonalPlace) {
      Alert.alert('当前设备不支持定位', '可以在输入框填写城市或附近地标。');
      return;
    }
    const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
    try {
      if (precise)
        await PermissionsAndroid.requestMultiple([
          coarse,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
      else if (!(await PermissionsAndroid.check(coarse)))
        await PermissionsAndroid.request(coarse);
      if (!(await PermissionsAndroid.check(coarse))) return settings();
      const name: string = await NativeModules.PersonalPlace.district();
      choose('我现在在' + name + '。' + question);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'CANCELLED') return;
      if (code === 'PERMISSION') return settings();
      if (code === 'DISABLED')
        return Alert.alert('手机定位已关闭', '请开启系统定位后重试。', [
          { text: '取消', style: 'cancel' },
          {
            text: '定位设置',
            onPress: () => NativeModules.PersonalPlace.openSettings(),
          },
        ]);
      if (code === 'COARSE_TIMEOUT' && !precise)
        return Alert.alert(
          '大致定位暂时没有信号',
          '可以选择允许精确定位，用 GPS 再试一次。只会把地名填入草稿。',
          [
            { text: '取消', style: 'cancel' },
            { text: '用 GPS 重试', onPress: () => lookup(true) },
          ],
        );
      Alert.alert(
        code === 'NO_DISTRICT' ? '无法把位置转换成地名' : '没有收到定位信号',
        '可在窗边重试，也可以直接填写所在城市。',
        [
          { text: '取消', style: 'cancel' },
          { text: '重试', onPress: () => lookup() },
        ],
      );
    }
  };
  Alert.alert(
    '使用大致位置',
    '仅本次向系统查询城市和区，可能使用最近 10 分钟的位置。请核对草稿里的地名再发送。BOT-A 不接收设备坐标。',
    [
      { text: '取消', style: 'cancel' },
      { text: '获取位置', onPress: () => lookup() },
    ],
  );
}
export function landmarks(turn: Turn) {
  const places = turn.answers.flatMap(
    m => m.canvas?.flatMap(b => b.items?.map(i => i.place) || []) || [],
  );
  return Array.from(
    new Set(places.filter((p): p is string => !!p && p.length <= 40)),
  ).slice(0, 18);
}
export function mapSearch(label: string) {
  return (
    'https://uri.amap.com/search?keyword=' +
    encodeURIComponent(label) +
    '&src=bot-a&callnative=1'
  );
}
function openMap(label: string) {
  Linking.openURL(mapSearch(label)).catch(() =>
    Linking.openURL('geo:0,0?q=' + encodeURIComponent(label)).catch(() =>
      Alert.alert('无法打开地图，请检查默认浏览器。'),
    ),
  );
}

type Tile = { x: number; y: number; z: number; left: number; top: number };
const side = 256;
export function mapTiles(
  point: Marker,
  width: number,
  height: number,
  z: number,
) {
  if (
    !width ||
    !height ||
    !Number.isFinite(point.lng) ||
    !Number.isFinite(point.lat) ||
    Math.abs(point.lng) > 180 ||
    Math.abs(point.lat) > 85
  )
    return [];
  const limit = 2 ** z;
  const x = ((point.lng + 180) / 360) * limit - width / (2 * side);
  const y =
    ((1 - Math.asinh(Math.tan((point.lat * Math.PI) / 180)) / Math.PI) / 2) *
      limit -
    height / (2 * side);
  const result: Tile[] = [];
  for (let i = Math.floor(x); i < x + width / side; i++) {
    for (
      let j = Math.max(0, Math.floor(y));
      j < Math.min(limit, y + height / side);
      j++
    ) {
      result.push({
        x: (i + limit) % limit,
        y: j,
        z,
        left: Math.round((i - x) * side),
        top: Math.round((j - y) * side),
      });
    }
  }
  return result;
}
// Fetch only intersecting tiles on user request and reuse them for at least 7 days.
const active = new Map<string, Promise<string>>();
const week = 7 * 86400000;
async function readTile(tile: Tile, dir: string) {
  const { x, y, z } = tile;
  const path = dir + '/' + z + '-' + x + '-' + y + '.png';
  const prior = active.get(path);
  if (prior) return prior;
  const work = (async () => {
    const cached = await RNFS.stat(path).catch(() => undefined);
    if (cached?.size && Date.now() - new Date(cached.mtime).getTime() < week)
      return 'file://' + path;
    const tmp = path + '.part';
    try {
      const result = await RNFS.downloadFile({
        fromUrl:
          'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png',
        toFile: tmp,
        headers: {
          'User-Agent': 'BOT-A/1.8 (Android; com.tokeny.personal.local)',
        },
        connectionTimeout: 6500,
        readTimeout: 9500,
      }).promise;
      if (result.statusCode !== 200 || result.bytesWritten < 50) throw Error();
      if (cached) await RNFS.unlink(path).catch(() => {});
      await RNFS.moveFile(tmp, path);
      return 'file://' + path;
    } catch {
      await RNFS.unlink(tmp).catch(() => {});
      return cached?.size ? 'file://' + path : '';
    }
  })();
  active.set(path, work);
  try {
    return await work;
  } finally {
    active.delete(path);
  }
}

export function panCenter(point: Marker, dx: number, dy: number, zoom: number) {
  const scale = side * 2 ** zoom;
  const x = point.lng - (dx * 360) / scale;
  const y =
    Math.asinh(Math.tan((point.lat * Math.PI) / 180)) +
    (dy * 2 * Math.PI) / scale;
  return {
    ...point,
    lng: ((x + 540) % 360) - 180,
    lat: Math.min(
      84.8,
      Math.max(-84.8, (Math.atan(Math.sinh(y)) * 180) / Math.PI),
    ),
  };
}
function MapPreview({ point: origin }: { point: Marker }) {
  const [point, recenter] = useState(origin);
  const offset = React.useRef(new Animated.ValueXY()).current;
  const start = React.useRef<{ x: number; y: number } | undefined>(undefined);
  const s = styles(),
    c = useColors();
  const [size, measure] = useState({ w: 0, h: 0 });
  const [zoom, change] = useState(14);
  const cancel = () => {
    start.current = undefined;
    offset.setValue({ x: 0, y: 0 });
  };
  const move = (e: GestureResponderEvent, done: boolean) => {
    const initial = start.current;
    if (!initial) return;
    const x = e.nativeEvent.pageX - initial.x;
    const y = e.nativeEvent.pageY - initial.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      cancel();
      return;
    }
    if (!done) {
      offset.setValue({ x, y });
      return;
    }
    cancel();
    if (Math.abs(x) + Math.abs(y) > 6)
      recenter(old => panCenter(old, x, y, zoom));
  };
  const [images, set] = useState<(Tile & { url: string })[]>();
  const [attempt, retry] = useState(0);
  React.useEffect(() => {
    let current = true;
    const tiles = mapTiles(point, size.w, size.h, zoom);
    if (!tiles.length) return;
    set(undefined);
    const dir = RNFS.CachesDirectoryPath + '/bot-a-osm';
    const work = async () => {
      await RNFS.mkdir(dir);
      const saved = await RNFS.readDir(dir);
      for (const file of saved) {
        if (!current) return;
        if (
          file.mtime &&
          Date.now() - new Date(file.mtime).getTime() > week * 2 &&
          !active.has(file.path)
        )
          await RNFS.unlink(file.path).catch(() => {});
      }
      const parts: (Tile & { url: string })[] = [];
      const load = async () => {
        while (current && tiles.length) {
          const tile = tiles.shift()!;
          const url = await readTile(tile, dir);
          if (url) parts.push({ ...tile, url });
          if (current && parts.length) set([...parts]);
        }
      };
      await Promise.all([load(), load()]);
      if (current)
        set(
          parts.some(
            t =>
              t.left <= size.w / 2 &&
              t.left + side > size.w / 2 &&
              t.top <= size.h / 2 &&
              t.top + side > size.h / 2,
          )
            ? [...parts]
            : [],
        );
    };
    work().catch(() => {
      if (current) set([]);
    });
    return () => {
      current = false;
    };
  }, [point, size.w, size.h, zoom, attempt]);
  const covered = images?.some(
    t =>
      t.left <= size.w / 2 &&
      t.left + side > size.w / 2 &&
      t.top <= size.h / 2 &&
      t.top + side > size.h / 2,
  );
  return (
    <View
      style={s.map}
      onLayout={e => {
        const { width: w, height: h } = e.nativeEvent.layout;
        measure({ w, h });
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[s.mapBody, { transform: offset.getTranslateTransform() }]}
      >
        {images?.map(t => (
          <Image
            key={t.url}
            source={{ uri: t.url }}
            style={[s.tile, { left: t.left, top: t.top }]}
          />
        ))}
      </Animated.View>
      <View
        style={s.mapBody}
        collapsable={false}
        onStartShouldSetResponder={() => true}
        onResponderGrant={e => {
          start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        }}
        onResponderMove={e => move(e, false)}
        onResponderRelease={e => move(e, true)}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={cancel}
      />
      {point !== origin && (
        <Pressable
          style={s.home}
          accessibilityLabel="回到预览区域"
          onPress={() => recenter(origin)}
        >
          <LocateFixed size={20} color={c.accent} />
        </Pressable>
      )}
      {covered ? null : images?.length === 0 ? (
        <Pressable style={s.retry} onPress={() => retry(n => n + 1)}>
          <Text style={s.label}>地图未加载，点此重试</Text>
        </Pressable>
      ) : (
        <ActivityIndicator color={c.accent} />
      )}
      <View style={s.zoom}>
        {[1, -1].map(step => (
          <Pressable
            style={s.key}
            accessibilityLabel={step > 0 ? '放大' : '缩小'}
            key={step}
            onPress={() => change(z => Math.min(16, Math.max(9, z + step)))}
          >
            <Text style={s.symbol}>{step === 1 ? '＋' : '−'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Preview({ name, close }: { name: string; close: () => void }) {
  const s = styles(),
    c = useColors();
  const [point, set] = useState<Marker | null>();
  React.useEffect(() => {
    let current = true;
    const timeout = setTimeout(() => {
      if (current) set(null);
      current = false;
    }, 11000);
    if (!NativeModules.PersonalPlace) set(null);
    else
      NativeModules.PersonalPlace.landmark(name)
        .then((m: Marker | null) => {
          if (current) set(m);
          clearTimeout(timeout);
        })
        .catch(() => {
          if (current) set(null);
        });
    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [name]);
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={s.page}>
        <View style={s.top}>
          <Text style={s.title}>{name}</Text>
          <Pressable accessibilityLabel="收起地图" onPress={close} hitSlop={12}>
            <X size={23} color={c.content.primary} />
          </Pressable>
        </View>
        {point ? (
          <>
            <Text style={s.note}>周边预览 · 具体位置请在高德确认</Text>
            <MapPreview point={point} />
            <Pressable
              onPress={() =>
                Linking.openURL(
                  'https://www.openstreetmap.org/copyright',
                ).catch(() => {})
              }
            >
              <Text style={s.note}>© OpenStreetMap contributors</Text>
            </Pressable>
          </>
        ) : (
          <View style={s.center}>
            {point === undefined ? (
              <ActivityIndicator color={c.accent} />
            ) : (
              <Text style={s.note}>
                手机暂时无法解析这个地名，可以在高德地图中搜索。
              </Text>
            )}
          </View>
        )}
        <Pressable style={s.go} onPress={() => openMap(name)}>
          <Navigation size={16} color={c.accent} />
          <Text style={s.label}>在高德选点导航</Text>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}
export function PlaceActions({
  turn,
  choose,
}: {
  turn: Turn;
  choose: (text: string) => void;
}) {
  const c = useColors(),
    s = styles();
  const [picked, select] = useState<string>();
  const names = landmarks(turn);
  const q = turn.question?.content || '';
  const offer =
    Platform.OS === 'android' &&
    /附近|我在哪|周围|我这里|我这边|当前位置|周边|离我最近/.test(q) &&
    !q.includes('我现在在');
  if (!names.length && !offer) return null;
  return (
    <Enter delay={240}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.row}
      >
        {offer && (
          <Pressable style={s.pill} onPress={() => locate(choose, q)}>
            <LocateFixed size={15} color={c.accent} />
            <Text style={s.label}>使用大致位置</Text>
          </Pressable>
        )}
        {names.map(name => (
          <Pressable
            key={name}
            style={s.pill}
            accessibilityLabel={'查看地图 ' + name}
            onPress={() => select(name)}
          >
            <MapPin size={15} color={c.accent} />
            <Text numberOfLines={1} style={s.label}>
              {name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {!!picked && <Preview name={picked} close={() => select(undefined)} />}
    </Enter>
  );
}
const styles = makeStyles(c => ({
  row: { paddingVertical: 6, gap: 8 },
  pill: {
    flexDirection: 'row',
    gap: 5,
    borderRadius: 18,
    alignItems: 'center',
    paddingHorizontal: 11,
    height: 36,
    backgroundColor: c.glass,
  },
  label: { fontSize: 13, fontWeight: '600', color: c.accent },
  page: { flex: 1, backgroundColor: c.bg.base },
  map: {
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    marginHorizontal: 14,
    borderRadius: 24,
  },
  tile: { position: 'absolute', width: side, height: side },
  mapBody: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  home: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    alignItems: 'center',
    justifyContent: 'center',
    width: 46,
    height: 46,
    borderRadius: 17,
    backgroundColor: c.bg.paper,
  },
  retry: { padding: 16, backgroundColor: c.bg.paper, borderRadius: 16 },
  zoom: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    borderRadius: 17,
    backgroundColor: c.bg.paper,
  },
  key: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { fontSize: 23, color: c.content.primary },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  top: { padding: 20, gap: 14, flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '600', flex: 1, color: c.content.primary },
  note: {
    fontSize: 13,
    color: c.content.muted,
    marginHorizontal: 18,
    marginVertical: 10,
  },
  go: {
    margin: 16,
    padding: 16,
    borderRadius: 22,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
  },
}));
