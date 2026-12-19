import React, { memo, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
  type ViewStyle,
  type StyleProp,
  useColorScheme,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  RadialGradient,
  Rect,
  Path,
  Ellipse,
} from 'react-native-svg';

export function useStill() {
  const [still, set] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(off => {
        if (mounted) set(off);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return still;
}

export const Enter = memo(function EnterView({
  children,
  delay = 0,
  lift = 14,
  style,
  skip = false,
}: {
  children: React.ReactNode;
  delay?: number;
  lift?: number;
  style?: StyleProp<ViewStyle>;
  skip?: boolean;
}) {
  const progress = useRef(new Animated.Value(skip ? 1 : 0)).current;
  const [settled, settle] = useState(skip);
  const still = useStill();
  useEffect(() => {
    if (still || skip || settled) {
      progress.setValue(1);
      return;
    }
    const a = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: lift > 60 ? 550 : 470,
      easing: Easing.bezier(0.2, 0.78, 0.27, 1),
      useNativeDriver: true,
      isInteraction: false,
    });
    // Keep the final state independent of animated nodes when a photo loads
    // or a live update arrives in the middle of the entrance.
    const end = setTimeout(() => settle(true), delay + 780);
    a.start(({ finished }) => {
      if (finished) settle(true);
    });
    return () => {
      clearTimeout(end);
      a.stop();
    };
  }, [delay, lift, progress, skip, still, settled]);
  return (
    <Animated.View
      style={[
        style,
        !settled && {
          opacity: progress.interpolate({
            inputRange: [0, 0.72, 1],
            outputRange: [0, 1, 1],
          }),
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [lift, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [lift > 60 ? 1.19 : 0.987, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
});

export const Atmosphere = memo(function AtmosphereView({
  empty,
}: {
  empty: boolean;
}) {
  const dark = useColorScheme() === 'dark';
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 880"
        preserveAspectRatio="none"
      >
        <Defs>
          <RadialGradient id="morning">
            <Stop
              stopColor={dark ? '#203B54' : '#CDEFFC'}
              stopOpacity={dark ? 0.55 : 0.64}
            />
            <Stop
              offset={1}
              stopColor={dark ? '#152F4E' : '#DAEAFF'}
              stopOpacity={0}
            />
          </RadialGradient>
          <RadialGradient id="iris">
            <Stop
              offset={0}
              stopColor={dark ? '#483475' : '#DCD5FF'}
              stopOpacity={0.52}
            />
            <Stop
              offset={1}
              stopColor={dark ? '#412579' : '#DFDAFF'}
              stopOpacity={0}
            />
          </RadialGradient>
          <RadialGradient id="warm">
            <Stop
              offset={0}
              stopColor={dark ? '#5C3151' : '#FFE1DF'}
              stopOpacity={0.34}
            />
            <Stop
              offset={1}
              stopColor={dark ? '#40253F' : '#FFF1EF'}
              stopOpacity={0}
            />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx="36"
          cy={empty ? 326 : 35}
          rx="312"
          ry="330"
          fill="url(#morning)"
        />
        <Ellipse
          cx="382"
          cy={empty ? 445 : 92}
          rx="334"
          ry="325"
          fill="url(#iris)"
        />
        <Ellipse
          cx="45"
          cy="860"
          rx="334"
          ry="235"
          fill="url(#iris)"
          opacity={0.55}
        />
        <Ellipse
          cx="364"
          cy="838"
          rx="257"
          ry="267"
          fill="url(#morning)"
          opacity={0.8}
        />
        <Ellipse
          cx="345"
          cy={empty ? 526 : 234}
          rx="160"
          ry="185"
          fill="url(#warm)"
        />
      </Svg>
    </View>
  );
});

export function Spectrum({
  id = 'spectrum',
  soft = false,
}: {
  id?: string;
  soft?: boolean;
}) {
  return (
    <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="12%">
      <Stop offset={0} stopColor={soft ? '#47DDD7' : '#31B8CA'} />
      <Stop offset="0.32" stopColor={soft ? '#458FFF' : '#457CF1'} />
      <Stop offset="0.62" stopColor={soft ? '#8163FE' : '#7058E8'} />
      <Stop offset="1" stopColor={soft ? '#FA87C4' : '#A66BEA'} />
    </LinearGradient>
  );
}
export const Jewel = memo(function JewelView({ size = 46 }: { size?: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 46 46">
        <Defs>
          <LinearGradient id="gem" x1="0%" x2="90%" y1="0%" y2="100%">
            <Stop offset={0} stopColor="#48C7E5" />
            <Stop offset="0.42" stopColor="#507BF9" />
            <Stop offset="0.74" stopColor="#785CE8" />
            <Stop offset="1" stopColor="#C18CF5" />
          </LinearGradient>
          <RadialGradient id="glint" cx="0.2" cy="0.1" r="0.8">
            <Stop offset={0} stopColor="white" stopOpacity="0.35" />
            <Stop offset="1" stopColor="white" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={46} height={46} rx={23} fill="url(#gem)" />
        <Rect width={46} height={46} rx={23} fill="url(#glint)" />
      </Svg>
    </View>
  );
});

// Several translucent strips share a tapered envelope. The mic envelope responds
// quickly and releases slowly, avoiding jumps between native meter samples.
export function ribbon(t: number, power: number, layer: number) {
  const top = [],
    base = [];
  const phase = layer * 1.16;
  for (let i = 0; i <= 52; i++) {
    const x = i / 52,
      env = Math.sin(Math.PI * x) ** 1.45;
    const k = x * 6.283;
    const a =
      Math.sin(1.65 * k - t + phase) * 0.62 +
      Math.cos(k * 3.3 + t * 0.63 - phase) * 0.26 +
      Math.sin(k * 4.9 - t * 1.24) * 0.13;
    const y = 33 + env * a * (10 + power * 26);
    const b =
      34 +
      env *
        (Math.sin(k * 2.45 - t * 0.75 + phase + 0.9) * (0.32 + power) * 8 +
          layer * 1.35);
    const point = (n: number) => (x * 320).toFixed(1) + ',' + n.toFixed(1);
    top.push(point(y));
    base.push(point(b));
  }
  const edge = 'M' + top.join('L');
  return { edge, fill: edge + 'L' + base.reverse().join('L') + 'Z' };
}
export const Ribbon = memo(function RibbonView({
  level,
  speaking,
  paused,
}: {
  level: number;
  speaking: boolean;
  paused: boolean;
}) {
  const still = useStill();
  const power = useRef(0);
  const [{ t, p }, set] = useState({ t: 0.8, p: 0.12 });
  const audio = useRef(level);
  audio.current = level;
  useEffect(() => {
    if (still || paused) return;
    let frame = 0,
      prev = 0,
      clock = 0,
      visible = AppState.currentState !== 'background';
    const listen = AppState.addEventListener('change', v => {
      visible = v === 'active';
    });
    function update(now: number) {
      if (visible && now - prev >= 34) {
        const dt = Math.min(68, now - prev);
        prev = now;
        const target = Math.min(
          1,
          Math.sqrt(Math.max(0, audio.current || 0)) * 1.8 +
            (speaking ? 0.28 : 0),
        );
        power.current +=
          (target - power.current) * (target > power.current ? 0.54 : 0.17);
        clock += dt * (0.00195 + 0.003 * power.current);
        set({ t: clock, p: power.current });
      }
      frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    return () => {
      listen.remove();
      cancelAnimationFrame(frame);
    };
  }, [still, paused, speaking]);
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 320 66"
      preserveAspectRatio="none"
    >
      <Defs>
        <Spectrum id="tide" soft />
      </Defs>
      {[0, 1, 2, 3].map(i => {
        const d = ribbon(t, p, i);
        return (
          <React.Fragment key={i}>
            <Path d={d.fill} fill="url(#tide)" opacity={0.14 + i * 0.04} />
            <Path
              d={d.edge}
              fill="none"
              stroke="url(#tide)"
              strokeWidth={i === 0 ? 1.65 : 0.8}
              opacity={0.76 - i * 0.1}
            />
          </React.Fragment>
        );
      })}
    </Svg>
  );
});
