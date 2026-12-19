import React from 'react';
import {
  Platform,
  StyleSheet,
  View,
  UIManager,
  requireNativeComponent,
  useColorScheme,
  type ViewProps,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const supported =
  Platform.OS === 'android' &&
  Number(Platform.Version) >= 31 &&
  UIManager.getViewManagerConfig('BotScene') &&
  UIManager.getViewManagerConfig('BotGlass');
export const SceneLayer = supported
  ? requireNativeComponent<ViewProps>('BotScene')
  : View;
const Blur = supported ? requireNativeComponent<ViewProps>('BotGlass') : View;
export function Glass({ round = 0 }: { round?: number }) {
  const dark = useColorScheme() === 'dark';
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, clip, { borderRadius: round }]}
    >
      <Blur style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="frost" x1="0%" x2="25%" y1="0%" y2="100%">
            <Stop
              stopColor={dark ? '#344061' : '#FFFFFF'}
              offset={0}
              stopOpacity={dark ? 0.65 : 0.73}
            />
            <Stop
              stopColor={dark ? '#1C243B' : '#F6FAFF'}
              offset={0.7}
              stopOpacity={dark ? 0.64 : 0.36}
            />
            <Stop
              stopColor={dark ? '#232B48' : '#FFFFFF'}
              offset={1}
              stopOpacity={dark ? 0.68 : 0.48}
            />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#frost)" />
      </Svg>
    </View>
  );
}
const clip = StyleSheet.create({ clip: { overflow: 'hidden' } }).clip;
