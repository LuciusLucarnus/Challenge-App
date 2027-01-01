import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useStore } from './store';
import { ThemePref } from './types';

/**
 * Two color schemes share the same structure. Light uses darker accents so
 * that text on light surfaces keeps at least 4.5:1 contrast.
 */
export interface ThemeColors {
  bg: string;
  bgOuter: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  borderStrong: string;
  borderInput: string;
  text: string;
  muted: string;
  faint: string;
  me: string;
  meText: string;
  meSoft: string;
  meBorder: string;
  rival: string;
  rivalSoft: string;
  rivalBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  coral: string;
  coralSoft: string;
  coralBorder: string;
  ok: string;
  okSoft: string;
  okBorder: string;
  gold: string;
  goldSoft: string;
  goldBorder: string;
  custom: string;
  customSoft: string;
  backdrop: string;
  overlay: string;
  onOverlay: string;
}

export const darkColors: ThemeColors = {
  bg: '#0A0B0D',
  bgOuter: '#040506',
  surface: '#13161B',
  surface2: '#1B1F26',
  surface3: '#2A3039',
  border: '#262B34',
  borderStrong: '#343B47',
  borderInput: '#5F6B7E',
  text: '#F4F6F8',
  muted: '#8D96A5',
  faint: '#7F8A9B',
  me: '#C6F432',
  meText: '#0A0B0D',
  meSoft: 'rgba(198,244,50,0.12)',
  meBorder: 'rgba(198,244,50,0.45)',
  rival: '#6EA8FF',
  rivalSoft: 'rgba(110,168,255,0.14)',
  rivalBorder: 'rgba(110,168,255,0.55)',
  danger: '#FF6B5E',
  dangerSoft: 'rgba(255,107,94,0.12)',
  dangerBorder: 'rgba(255,107,94,0.35)',
  coral: '#FF6F61',
  coralSoft: 'rgba(255,111,97,0.14)',
  coralBorder: 'rgba(255,111,97,0.42)',
  ok: '#4FD6A0',
  okSoft: 'rgba(79,214,160,0.13)',
  okBorder: 'rgba(79,214,160,0.42)',
  gold: '#FFC447',
  goldSoft: 'rgba(255,196,71,0.14)',
  goldBorder: 'rgba(255,196,71,0.4)',
  custom: '#B0A2FF',
  customSoft: 'rgba(163,146,255,0.15)',
  backdrop: 'rgba(0,0,0,0.62)',
  overlay: 'rgba(4,5,6,0.72)',
  onOverlay: '#FFFFFF',
};

export const lightColors: ThemeColors = {
  bg: '#F3F5F8',
  bgOuter: '#E2E6EC',
  surface: '#FFFFFF',
  surface2: '#EDF0F5',
  surface3: '#DFE4EC',
  border: '#D5DBE4',
  borderStrong: '#B4BECB',
  borderInput: '#7A879A',
  text: '#0F131A',
  muted: '#3F4959',
  faint: '#5B6678',
  me: '#3F7300',
  meText: '#FFFFFF',
  meSoft: 'rgba(63,115,0,0.10)',
  meBorder: 'rgba(63,115,0,0.45)',
  rival: '#1F5FD0',
  rivalSoft: 'rgba(31,95,208,0.10)',
  rivalBorder: 'rgba(31,95,208,0.45)',
  danger: '#BE3328',
  dangerSoft: 'rgba(190,51,40,0.08)',
  dangerBorder: 'rgba(190,51,40,0.35)',
  coral: '#B93A2B',
  coralSoft: 'rgba(185,58,43,0.09)',
  coralBorder: 'rgba(185,58,43,0.38)',
  ok: '#0D7550',
  okSoft: 'rgba(13,117,80,0.09)',
  okBorder: 'rgba(13,117,80,0.38)',
  gold: '#8A5D00',
  goldSoft: 'rgba(138,93,0,0.09)',
  goldBorder: 'rgba(138,93,0,0.38)',
  custom: '#5B45C9',
  customSoft: 'rgba(91,69,201,0.10)',
  backdrop: 'rgba(15,23,42,0.45)',
  overlay: 'rgba(10,14,20,0.66)',
  onOverlay: '#FFFFFF',
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 999,
};

export type ThemeScheme = 'light' | 'dark';

interface ThemeValue {
  scheme: ThemeScheme;
  colors: ThemeColors;
  pref: ThemePref;
  setPref: (pref: ThemePref) => void;
}

const ThemeContext = createContext<ThemeValue>({
  scheme: 'dark',
  colors: darkColors,
  pref: 'system',
  setPref: () => {},
});

/**
 * Resolves the theme preference from the store: "system" follows the device
 * setting (useColorScheme), "light" and "dark" force a scheme.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { ready, theme, setTheme } = useStore();
  const system = useColorScheme();
  const pref: ThemePref = ready ? theme : 'system';
  const scheme: ThemeScheme =
    pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;

  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      colors: scheme === 'light' ? lightColors : darkColors,
      pref,
      setPref: setTheme,
    }),
    [scheme, pref, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

export function useColors(): ThemeColors {
  return useContext(ThemeContext).colors;
}

/** Builds a StyleSheet once per color scheme. Pass a module-level factory. */
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const colors = useColors();
  return useMemo(() => factory(colors), [factory, colors]);
}
