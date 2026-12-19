import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  FileCheck2,
  X,
  ChevronRight,
  Clock3,
  CirclePause,
} from 'lucide-react-native';
import { Enter } from './Aurora';
import { request, type WorkItem, type Message } from './api';
import { makeStyles, useColors } from './theme';

type Props = {
  work?: WorkItem[];
  token: string;
  view: (item: Message) => void;
  handleError: (err: unknown) => void;
};
export function WorkTray({ work, token, view, handleError }: Props) {
  const s = styles(),
    c = useColors();
  const [seen, setSeen] = useState<number[]>([]);
  const visible = work?.filter(
    row => !row.delivery || !seen.includes(row.delivery.id),
  );
  if (!visible?.length) return null;
  const dismiss = async (id: number) => {
    setSeen(prev => [...prev.slice(-63), id]);
    try {
      await request('/work/seen', token, { id });
    } catch (error) {
      setSeen(prev => prev.filter(x => x !== id));
      handleError(error);
    }
  };
  return (
    <ScrollView
      style={s.tray}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={visible.length > 2}
      contentContainerStyle={s.stack}
    >
      {visible.map(row => {
        const item = row.delivery;
        const waiting = row.state === 'paused' || row.state === 'waiting';
        const tint = waiting ? c.content.muted : item ? c.active : c.accent;
        const Icon = waiting ? CirclePause : item ? FileCheck2 : Clock3;
        const title = item?.name || row.title;
        return (
          <Enter key={item ? 'm' + item.id : 't' + row.id} lift={8}>
            <View style={s.row}>
              <Pressable
                accessibilityLabel={item ? '查看' + title : undefined}
                disabled={!item}
                onPress={() => {
                  if (item) {
                    view(item);
                    dismiss(item.id);
                  }
                }}
                style={s.open}
              >
                <View style={s.thumb}>
                  <Icon color={tint} size={19} />
                </View>
                <View style={s.body}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={s.title}
                  >
                    {title}
                  </Text>
                  <Text numberOfLines={1} style={[s.note, { color: tint }]}>
                    {waiting
                      ? row.note
                      : item
                      ? item.fileId
                        ? '已完成 · 点击预览'
                        : '已完成 · 查看结果'
                      : row.note}
                  </Text>
                  {!item && !waiting && (
                    <View style={s.track}>
                      <View
                        style={[
                          s.fill,
                          {
                            width: ((row.progress || 0) + '%') as `${number}%`,
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
                {!!item && <ChevronRight size={15} color={c.content.muted} />}
              </Pressable>
              {!!item && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="收起文件通知"
                  style={s.close}
                  hitSlop={4}
                  onPress={() => dismiss(item.id)}
                >
                  <X size={17} color={c.content.muted} />
                </Pressable>
              )}
            </View>
          </Enter>
        );
      })}
    </ScrollView>
  );
}

const styles = makeStyles(c => ({
  tray: { maxHeight: 144, flexGrow: 0 },
  stack: { gap: 6 },
  row: {
    backgroundColor: c.glass,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rim,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 66,
  },
  open: {
    paddingVertical: 9,
    paddingLeft: 12,
    paddingRight: 9,
    flexDirection: 'row',
    gap: 11,
    flex: 1,
    alignItems: 'center',
  },
  thumb: {
    width: 37,
    height: 37,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: c.bg.overlay,
  },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 14, fontWeight: '600', color: c.content.primary },
  note: { fontSize: 12, lineHeight: 16 },
  track: {
    marginTop: 1,
    height: 3,
    borderRadius: 3,
    backgroundColor: c.border.default,
    marginRight: 7,
  },
  fill: { backgroundColor: c.accent, borderRadius: 3, height: 3 },
  close: {
    height: 44,
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
