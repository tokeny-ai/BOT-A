import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useColors } from './theme';

export function Ink() {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: c.button }]}
    />
  );
}
// Both edges follow the same periodic curve. Their varying separation
// forms one continuous, tapered ribbon with a quiet, transparent centre.
const circle = Array.from({ length: 80 }, (_, i) => {
  const a = (i * Math.PI) / 40;
  return { a, x: Math.cos(a), y: Math.sin(a) };
});
type Motion = 'rest' | 'listening' | 'thinking' | 'speaking' | 'paused';
export function contour(
  t: number,
  power: number,
  motion: Motion,
  small: boolean,
) {
  const amplitude =
    motion === 'paused'
      ? 0
      : (motion === 'thinking' ? 1.75 : motion === 'listening' ? 1.1 : 0.72) +
        power * 3.35;
  const outside: string[] = [],
    inside: string[] = [],
    mid: string[] = [];
  const lobe = Math.sin(1.2 * t);
  for (const { a, x, y } of circle) {
    const swell =
      0.6 * Math.sin(3 * a - t) +
      0.32 * Math.sin(2 * a + t * 1.27) +
      0.2 * Math.cos(5 * a - 1.7 * t + lobe);
    const radius =
      34.6 + amplitude * swell + power * 3.1 + 0.55 * Math.sin(t * 1.45);
    const highlight =
      0.5 + 0.5 * Math.cos(2 * a - t * 1.4 + 0.5 * Math.sin(3 * a + t));
    const width =
      (small ? 3.1 : 1.04) +
      (small ? 2 : 2.35 + power * 1.8) * highlight * highlight;
    const point = (r: number) =>
      (50 + x * r).toFixed(2) + ',' + (50 + y * r).toFixed(2);
    outside.push(point(radius + width * 0.5));
    inside.push(point(radius - width * 0.5));
    mid.push(point(radius));
  }
  return {
    outline: 'M' + outside.join('L') + 'ZM' + inside.reverse().join('L') + 'Z',
    mid: 'M' + mid.join('L') + 'Z',
  };
}

export function Glow({
  size,
  level = 0,
  active = false,
  typing = '',
  mode,
}: {
  size: number;
  level?: number;
  active?: boolean;
  typing?: string;
  mode?: Motion;
}) {
  const c = useColors();
  const motion = mode ?? (active ? 'thinking' : 'rest');
  const small = size < 75;
  const id = 'ink' + React.useId().replace(/[^a-z0-9]/gi, '');
  const [reduce, setReduce] = useState(false);
  const [visible, setVisible] = useState(
    AppState.currentState !== 'background',
  );
  const [{ t, power }, draw] = useState({ t: 0.4, power: 0 });
  const frame = useRef({
    t: 0.4,
    power: 0,
    impulse: 0,
    previous: typing,
    volume: 0,
  });
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (alive) setReduce(value);
      })
      .catch(() => {});
    const access = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduce,
    );
    const visibility = AppState.addEventListener('change', s =>
      setVisible(s === 'active'),
    );
    return () => {
      alive = false;
      access.remove();
      visibility.remove();
    };
  }, []);
  useEffect(() => {
    const f = frame.current;
    f.volume = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
    if (f.previous !== typing) {
      f.previous = typing;
      f.impulse = reduce ? 0 : Math.min(1, f.impulse * 0.56 + 0.68);
    }
  }, [level, typing, reduce]);
  const moving =
    motion !== 'paused' &&
    (motion !== 'rest' || !small || !!typing || level > 0);
  useEffect(() => {
    if (!visible || reduce || motion === 'paused') {
      frame.current.impulse = 0;
      frame.current.power = 0;
      draw({ t: 0.4, power: 0 });
      return;
    }
    const f = frame.current;
    let handle = 0;
    let previous = 0;
    const tick = (now: number) => {
      if (
        previous === 0 ||
        now - previous >=
          (motion === 'rest' && !f.impulse && !f.volume ? 54 : 30)
      ) {
        const dt =
          previous === 0 ? 0.032 : Math.min(0.09, (now - previous) * 0.001);
        previous = now;
        const input = Math.max(f.volume, f.impulse);
        f.power +=
          (input - f.power) *
          (1 - Math.exp(-dt * (input > f.power ? 18 : 6.5)));
        f.impulse *= Math.exp(-dt * 5);
        const speed =
          motion === 'thinking'
            ? 2.9
            : motion === 'speaking'
            ? 1.55
            : motion === 'listening'
            ? 0.92
            : 0.59;
        f.t += dt * (speed + f.power * 3.0);
        draw({ t: f.t, power: f.power });
        if (!moving && f.power < 0.005 && f.impulse < 0.005) return;
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [motion, moving, reduce, visible]);
  const shape = useMemo(
    () => contour(t, power, motion, small),
    [t, power, motion, small],
  );
  const echo = useMemo(
    () =>
      small ? undefined : contour(-t * 0.78 + 1.6, power * 0.75, motion, false),
    [small, t, power, motion],
  );
  const dark = c.bg.base === '#101114';
  const a = t * 0.64;
  const dx = 35 * Math.cos(a),
    dy = 35 * Math.sin(a);
  const listening = motion === 'listening';
  const speaking = motion === 'speaking';
  return (
    <View
      pointerEvents="none"
      style={[styles.frame, { width: size, height: size }]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient
            id={id}
            gradientUnits="userSpaceOnUse"
            x1={50 - dx}
            y1={50 - dy}
            x2={50 + dx}
            y2={50 + dy}
          >
            <Stop
              offset="0"
              stopColor={listening ? '#32C8BD' : dark ? '#74DEFF' : '#52BDC9'}
            />
            <Stop offset="0.34" stopColor={dark ? '#83AFFF' : '#598CF0'} />
            <Stop offset="0.68" stopColor={dark ? '#ABA1FF' : '#7361DD'} />
            <Stop
              offset="1"
              stopColor={speaking ? '#E798D9' : dark ? '#D8A6FF' : '#AE87ED'}
            />
          </LinearGradient>
        </Defs>
        {!small && (
          <Path
            d={shape.mid}
            fill="none"
            stroke={'url(#' + id + ')'}
            strokeWidth={6.5 + power * 3}
            opacity={0.055 + power * 0.065}
            strokeLinejoin="round"
          />
        )}
        {echo && (
          <>
            <Path
              d={echo.mid}
              fill="none"
              stroke={'url(#' + id + ')'}
              strokeWidth={0.72 + power * 0.6}
              opacity={0.38 + power * 0.25}
            />
            <Path
              d={echo.outline}
              transform="translate(4 4) scale(0.92)"
              fill={'url(#' + id + ')'}
              opacity={0.08 + power * 0.08}
            />
          </>
        )}
        <Path d={shape.outline} fill={'url(#' + id + ')'} fillRule="evenodd" />
      </Svg>
    </View>
  );
}
export function Meter({ level }: { level: number }) {
  const c = useColors();
  return (
    <View style={styles.meter} accessibilityElementsHidden>
      {[0.32, 0.56, 0.93, 0.7, 1, 0.6, 0.28].map((k, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            { backgroundColor: c.accent, height: 3 + k * level * 24 },
          ]}
        />
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center' },
  meter: { height: 30, gap: 4, flexDirection: 'row', alignItems: 'center' },
  bar: { width: 3, borderRadius: 3 },
});
