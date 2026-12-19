import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  UIManager,
  requireNativeComponent,
  type ViewProps,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useColors } from './theme';
import { MarkdownContent } from './components/MarkdownContent';

export function chunks(source: string, limit: number) {
  const text = source
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s，。！？]+/g, '')
    .replace(/[*_#\x60|~]/g, '')
    .trim();
  const parts: string[] = [];
  let line = '';
  for (const ch of text) {
    line += ch;
    if (
      line.length >= limit ||
      /[！。？；\n!?]/.test(ch) ||
      (line.length >= limit * 0.5 && /[，,：、 ]/.test(ch))
    ) {
      if (line.trim()) parts.push(line.trim());
      line = '';
    }
  }
  if (line.trim()) parts.push(line.trim());
  return parts;
}
function useReduced() {
  const [off, set] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => {
        if (alive) set(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return off;
}

export function Lyrics({
  text,
  position,
  duration,
  speaking,
}: {
  text: string;
  position: number;
  duration: number;
  speaking: boolean;
}) {
  const { width, fontScale } = useWindowDimensions(),
    c = useColors();
  const off = useReduced();
  const lines = useMemo(
    () =>
      chunks(
        text,
        Math.min(19, Math.max(6, Math.floor((width - 70) / 16 / fontScale))),
      ),
    [text, width, fontScale],
  );
  const weights = useMemo(
    () =>
      lines.map(
        x =>
          Math.max(3, x.replace(/[，。？！；]/g, '').length) +
          (/[，。？！；]$/.test(x) ? 1.4 : 0.3),
      ),
    [lines],
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let progress = duration > 0 ? (total * position) / duration : position / 235;
  let index = 0;
  while (index < lines.length - 1 && progress >= weights[index])
    progress -= weights[index++];
  if (!speaking) index = Math.max(0, lines.length - 1);
  const shift = useRef(new Animated.Value(1)).current;
  const current = lines[index];
  useEffect(() => {
    if (off) {
      shift.setValue(1);
      return;
    }
    shift.setValue(0);
    const motion = Animated.timing(shift, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
      isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [shift, current, off]);
  return (
    <View style={s.lyrics} accessibilityLiveRegion="polite">
      <Animated.View
        style={{
          opacity: shift.interpolate({
            inputRange: [0, 1],
            outputRange: [0.2, 1],
          }),
          transform: [
            {
              translateY: shift.interpolate({
                inputRange: [0, 1],
                outputRange: [16, 0],
              }),
            },
          ],
        }}
      >
        <Text numberOfLines={1} style={[s.past, { color: c.content.muted }]}>
          {speaking ? lines[index - 1] : ''}
        </Text>
        <Text
          numberOfLines={2}
          style={[
            s.now,
            { color: speaking ? c.content.primary : c.content.muted },
          ]}
        >
          {current}
        </Text>
      </Animated.View>
    </View>
  );
}
const Mask =
  Platform.OS === 'android' && UIManager.getViewManagerConfig('PersonalInk')
    ? requireNativeComponent<ViewProps>('PersonalInk')
    : null;

// Keep a single layout tree, even across partial -> final and motion changes.
export function Ink({
  animate,
  children,
}: {
  animate: boolean;
  children: React.ReactNode;
}) {
  const enabled = useRef(animate).current;
  if (!enabled) return <>{children}</>;
  if (Mask) return <Mask collapsable={false}>{children}</Mask>;
  return <Fade>{children}</Fade>;
}

function Fade({ children }: { children: React.ReactNode }) {
  const off = useReduced();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (off) {
      opacity.setValue(1);
      return;
    }
    const motion = Animated.timing(opacity, {
      toValue: 1,
      duration: 820,
      useNativeDriver: true,
      isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [opacity, off]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

export function Answer({
  content,
  animate,
}: {
  content: string;
  animate: boolean;
}) {
  return (
    <Ink animate={animate}>
      <MarkdownContent content={content} selectable />
    </Ink>
  );
}
const s = StyleSheet.create({
  lyrics: {
    height: 102,
    paddingHorizontal: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  past: { fontSize: 13, lineHeight: 21, opacity: 0.48, textAlign: 'center' },
  now: {
    fontSize: 16,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 4,
    minHeight: 45,
    fontWeight: '500',
  },
});
