import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  View,
  ScrollView,
  Text,
  StyleSheet,
} from 'react-native';
import { Sparkles, X, ArrowUpRight } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Ahead } from './api';
import { makeStyles, useColors } from './theme';
import { Enter } from './Aurora';

export function Prepared({
  item,
  choose,
}: {
  item: Ahead;
  choose: (text: string) => void;
}) {
  const [visible, show] = useState(false);
  const s = useStyles(),
    c = useColors();
  const close = () => show(false);
  return (
    <Enter lift={0} style={s.wrap}>
      <Pressable
        hitSlop={5}
        style={s.pill}
        accessibilityRole="button"
        accessibilityLabel={'查看已准备的' + item.title}
        onPress={() => show(true)}
      >
        <Sparkles size={14} color={c.accent} />
        <Text numberOfLines={1} style={s.label}>
          {item.title}
        </Text>
      </Pressable>
      <Modal
        visible={visible}
        onRequestClose={close}
        transparent
        animationType="fade"
      >
        <View style={s.shade}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel="收起草稿"
            onPress={close}
          />
          <SafeAreaView style={s.sheet} edges={['bottom', 'left', 'right']}>
            <View style={s.bar}>
              <Sparkles size={17} color={c.accent} />
              <Text style={s.heading}>{item.title}</Text>
              <Pressable accessibilityLabel="关闭" hitSlop={12} onPress={close}>
                <X color={c.content.muted} size={22} />
              </Pressable>
            </View>
            <ScrollView>
              <Text selectable style={s.body}>
                {item.preview}
              </Text>
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              style={s.next}
              onPress={() => {
                close();
                choose('请基于这份草稿继续完善。\n' + item.preview + '\n');
              }}
            >
              <Text style={s.action}>带入输入框</Text>
              <ArrowUpRight size={17} color={c.accent} />
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>
    </Enter>
  );
}
const useStyles = makeStyles(c => ({
  wrap: { flexShrink: 1, minWidth: 0, maxWidth: '51%' },
  pill: {
    overflow: 'hidden',
    borderRadius: 18,
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 9,
    height: 34,
    gap: 4,
    backgroundColor: c.glass,
  },
  label: { fontSize: 13, color: c.accent, flexShrink: 1 },
  shade: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(10,17,40,0.23)',
  },
  sheet: {
    maxHeight: '78%',
    paddingHorizontal: 24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: c.bg.paper,
  },
  bar: {
    gap: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 21,
  },
  heading: {
    fontSize: 20,
    fontWeight: '600',
    color: c.content.primary,
    flex: 1,
  },
  body: { fontSize: 18, lineHeight: 29, color: c.content.primary },
  next: {
    paddingVertical: 20,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  action: { fontWeight: '500', fontSize: 16, color: c.accent },
}));
