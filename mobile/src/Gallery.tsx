import React, { useContext, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Download, RefreshCw } from 'lucide-react-native';
import { Enter, useStill } from './Aurora';
import { ScenePhoto } from './Scene';
import type { Message } from './api';
import { fileData } from './files';
import { makeStyles, useColors } from './theme';

import type { OpenFile } from './photos';
type Actions = {
  token: string;
  open: OpenFile;
  download: (m: Message, data?: string) => void;
};
function Photo({
  m,
  index,
  cache,
  token,
  open,
  download,
}: Actions & { m: Message; index: number; cache: Map<string, string> }) {
  const s = styles(),
    c = useColors(),
    still = useStill();
  const [attempt, retry] = useState(0);
  const [data, setData] = useState('');
  const [failed, fail] = useState(false);
  const [ready, show] = useState(false);
  const share = useContext(ScenePhoto);
  const id = m.fileId!;
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setData('');
    fail(false);
    show(false);
    fileData(token, { fileId: id }, controller)
      .then(bytes => {
        if (active) {
          cache.set(id, bytes);
          setData(bytes);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      cache.delete(id);
      controller.abort();
    };
    // Long polling may replace the message object without changing the original.
  }, [id, token, attempt, cache]);
  const uri = data && 'data:' + m.mime + ';base64,' + data;
  return (
    <View style={s.tile}>
      {failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="重试加载图片"
          style={s.retry}
          onPress={() => retry(v => v + 1)}
        >
          <RefreshCw size={18} color={c.content.muted} />
          <Text style={s.retryLabel}>重新加载</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={'查看第' + (index + 1) + '张原图'}
          style={({ pressed }) => [s.fill, pressed && s.dim]}
          disabled={!data}
          onPress={() => open(m, data)}
        >
          {!!uri && (
            <Image
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              fadeDuration={still ? 0 : 280}
              resizeMethod="resize"
              resizeMode="cover"
              onLoad={() => {
                show(true);
                if (!index) share(id, uri);
              }}
              onError={() => fail(true)}
            />
          )}
        </Pressable>
      )}
      {ready && !failed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'保存第' + (index + 1) + '张原图'}
          hitSlop={6}
          style={({ pressed }) => [s.save, pressed && s.dim]}
          onPress={() => download(m, data)}
        >
          <Download size={16} strokeWidth={2} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}
export function Gallery({ items, ...actions }: Actions & { items: Message[] }) {
  const s = styles();
  const cache = useRef(new Map<string, string>()).current;
  const open: OpenFile = (message, data) => {
    if (items.length === 1) return actions.open(message, data);
    actions.open(
      message,
      data,
      items.map(m => ({ message: m, data: cache.get(m.fileId!) })),
    );
  };
  const tile = (i: number) => (
    <Photo
      key={items[i].fileId}
      m={items[i]}
      index={i}
      cache={cache}
      {...actions}
      open={open}
    />
  );
  const three = items.length === 3;
  return (
    <Enter lift={8} style={[s.row, items.length === 2 ? s.pair : s.large]}>
      {three ? <View style={s.hero}>{tile(0)}</View> : tile(0)}
      {three ? (
        <View style={s.stack}>
          {tile(1)}
          {tile(2)}
        </View>
      ) : items.length === 2 ? (
        tile(1)
      ) : null}
    </Enter>
  );
}
const styles = makeStyles(c => ({
  row: { width: '100%', flexDirection: 'row', gap: 8 },
  pair: { aspectRatio: 1.68 },
  large: { aspectRatio: 1.22 },
  hero: { flex: 1.55 },
  stack: { flex: 1, gap: 8 },
  tile: {
    flex: 1,
    borderRadius: 21,
    overflow: 'hidden',
    backgroundColor: c.bg.overlay,
  },
  fill: { flex: 1 },
  dim: { opacity: 0.78 },
  retry: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  retryLabel: { fontSize: 13, color: c.content.muted },
  save: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(10,16,32,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
