import { isPhoto } from './photos';
import React, {
  createContext,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { Turn } from './Stage';
import { useStill } from './Aurora';

export const ScenePhoto = createContext<(query: string, url: string) => void>(
  () => {},
);
const colors = {
  sea: ['#58b9c9', '#889ede'],
  forest: ['#77b999', '#d9c98d'],
  sun: ['#f1bd76', '#e7abb1'],
  dusk: ['#777fc2', '#9585bb'],
  rose: ['#df9d9f', '#debc8e'],
  iris: ['#ada0df', '#8ababf'],
  rain: ['#7694b7', '#729baf'],
  cloud: ['#90b7ca', '#b5b4ce'],
  snow: ['#98bdd7', '#d4d9ed'],
  night: ['#696ba0', '#668ab6'],
};
export function sceneFor(turn?: Turn) {
  const blocks = turn?.answers.flatMap(a => a.canvas || []) || [];
  const weather = blocks.find(b => b.weather)?.weather;
  const first = blocks.find(b => b.mood)?.mood;
  const photo =
    turn?.answers.find(isPhoto)?.fileId ??
    blocks.flatMap(b => b.items || []).find(i => i.query)?.query;
  const topic =
    (turn?.question?.content || '') +
    ' ' +
    (blocks[0]?.title || turn?.answers[0]?.content.slice(0, 55) || '');
  const mood =
    weather ||
    first ||
    (/自然|健康|运动|花草|森林|植物|跑步|骑行|减肥|树木/.test(topic)
      ? 'forest'
      : /食|吃|餐|下午茶|烘焙|美味|小菜|咖啡/.test(topic)
      ? 'sun'
      : /心情|音乐|电影|睡|情绪|开心|故事|美术|写作/.test(topic)
      ? 'rose'
      : /夜|月亮|星空|宇宙|天文/.test(topic)
      ? 'dusk'
      : photo || /城市|游|路线|车次|地铁|出行|机场|海|湖|山/.test(topic)
      ? 'sea'
      : /研究|编程|报表|方案|工作|演示|ppt|设计|学习|计划|步骤|课/i.test(
          topic,
        ) || blocks.length
      ? 'iris'
      : undefined);
  return { mood, weather, query: photo };
}
type SceneState = Omit<ReturnType<typeof sceneFor>, 'query'> & { url?: string };
function Sky({
  weather,
  still,
}: {
  weather: SceneState['weather'];
  still: boolean;
}) {
  const { height } = useWindowDimensions();
  const phase = useRef(new Animated.Value(0)).current;
  const snow = weather === 'snow',
    falling = weather === 'rain' || snow;
  useEffect(() => {
    if (still || !weather) return;
    const motion = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: falling ? (snow ? 7500 : 1800) : 16000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    motion.start();
    return () => motion.stop();
  }, [still, weather, phase, snow, falling]);
  const skyTop = falling ? -height / 4 : 0;
  const tracks = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => [
        (i * 73 + 29) % 400,
        (i * i * 29 + 7 * i) % 200,
      ]),
    [],
  );
  if (!weather || still) return null;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          top: skyTop,
          transform: falling
            ? [
                {
                  translateY: phase.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, height / 4],
                  }),
                },
              ]
            : [
                {
                  translateX: phase.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [-22, 26, -22],
                  }),
                },
              ],
        },
      ]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={falling ? '0 0 400 1000' : '0 0 400 800'}
        preserveAspectRatio="none"
      >
        {falling ? (
          [0, 200, 400, 600, 800].map((offset, k) =>
            snow ? (
              tracks.map(([x, y], i) => (
                <Circle
                  key={k + '-' + i}
                  cx={x}
                  cy={offset + y}
                  r={1 + (i % 3) * 0.52}
                  opacity="0.6"
                  fill="#fff"
                />
              ))
            ) : (
              <Path
                key={k}
                d={tracks
                  .map(
                    ([x, y], i) =>
                      'M' + x + ' ' + (y + offset) + 'l-2 ' + (7 + (i % 7)),
                  )
                  .join(' ')}
                stroke="#668fb7"
                strokeWidth={1.05}
                opacity={0.32}
                strokeLinecap="round"
              />
            ),
          )
        ) : (
          <>
            <Defs>
              <RadialGradient id="light">
                <Stop
                  stopColor={weather === 'sun' ? '#fff4c9' : '#ffffff'}
                  stopOpacity={weather === 'night' ? 0.18 : 0.72}
                />
                <Stop offset="1" stopColor="#fff" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle
              cx={282}
              cy={145}
              r={weather === 'night' ? 64 : 154}
              fill="url(#light)"
            />
            {weather === 'night' &&
              tracks.map(([x, y], i) => (
                <Circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={(i % 3) * 0.42 + 0.44}
                  fill="white"
                  opacity="0.65"
                />
              ))}
          </>
        )}
      </Svg>
    </Animated.View>
  );
}
const Layer = memo(function SceneLayer({
  state,
  still,
}: {
  state: SceneState;
  still: boolean;
}) {
  const dark = useColorScheme() === 'dark';
  if (!state.mood) return null;
  const dim = dark ? 0.15 : 0.115;
  const [a, b] = colors[state.mood] || colors.iris;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 820"
        preserveAspectRatio="none"
      >
        <Defs>
          {[a, b].map((v, i) => (
            <RadialGradient id={'scene' + i} key={i}>
              <Stop stopColor={v} stopOpacity={dark ? 0.24 : 0.42} />
              <Stop
                offset="0.54"
                stopColor={v}
                stopOpacity={dark ? 0.12 : 0.24}
              />
              <Stop offset="1" stopColor={v} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Rect x="-270" y="-320" width="780" height="830" fill="url(#scene0)" />
        <Rect x="-105" y="280" width="840" height="880" fill="url(#scene1)" />
      </Svg>
      {state.url && (
        <Animated.Image
          source={{ uri: state.url }}
          style={[StyleSheet.absoluteFill, { opacity: dim }]}
          resizeMethod="resize"
          resizeMode="cover"
          blurRadius={15}
          fadeDuration={660}
        />
      )}
      <Sky still={still} weather={state.weather} />
    </View>
  );
});
export const Scene = memo(function SceneView({
  mood,
  weather,
  url,
}: SceneState) {
  const still = useStill();
  const value = useRef(new Animated.Value(1)).current;
  const [pair, set] = useState<{ prev?: SceneState; next: SceneState }>({
    next: { mood, weather, url },
  });
  useEffect(() => {
    value.setValue(still ? 1 : 0);
    set(old => ({
      prev: still ? undefined : old.next,
      next: { mood, weather, url },
    }));
    if (still) return;
    const transition = Animated.timing(value, {
      toValue: 1,
      duration: 1050,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished) set(old => ({ next: old.next }));
    });
    return () => transition.stop();
  }, [mood, weather, url, value, still]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pair.prev && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: value.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0],
              }),
            },
          ]}
        >
          <Layer state={pair.prev} still={still} />
        </Animated.View>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: value }]}>
        <Layer state={pair.next} still={still} />
      </Animated.View>
    </View>
  );
});
