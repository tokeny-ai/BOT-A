import { useMemo } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';

const light = {
  content: { primary: '#1C2340', muted: '#626C8A' },
  bg: { base: '#FCFCFD', paper: '#FFFFFF', overlay: '#EDF0FC' },
  glass: 'rgba(255,255,255,0.84)',
  rim: 'rgba(255,255,255,0.96)',
  shadow: 'rgba(66,74,149,0.13)',
  accent: '#6267CC',
  border: { default: '#E1E5F7', strong: '#CBCFF2' },
  code: { fg: '#5657CF', bg: '#ECEEFB' },
  button: '#565EC0',
  inverse: '#FFFFFF',
  active: '#2EA79C',
  error: '#AB3255',
  user: '#EEF0F7',
};
const dark: ThemeColors = {
  content: { primary: '#F2F3FF', muted: '#AFB9D6' },
  bg: { base: '#101114', paper: '#191B20', overlay: '#2A3452' },
  glass: 'rgba(30,38,62,0.92)',
  rim: 'rgba(183,198,255,0.18)',
  shadow: 'rgba(0,0,0,0.24)',
  accent: '#B2ACFF',
  border: { default: '#37405D', strong: '#525C81' },
  code: { fg: '#B4B9FF', bg: '#252739' },
  button: '#6863E8',
  inverse: '#FFFFFF',
  active: '#68DFCB',
  error: '#FFA2AB',
  user: '#292D3A',
};
export type ThemeColors = typeof light;
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);
export const textSize = (n: number) => n;
export const radius = { sm: 4, md: 9, lg: 14 };
export const font = {
  mono: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
};
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(
  fn: (colors: ThemeColors) => T,
) {
  return function useStyles() {
    const colors = useColors();
    return useMemo(() => StyleSheet.create(fn(colors)), [colors]);
  };
}
