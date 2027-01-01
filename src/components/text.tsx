import React from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  TextInputProps,
  TextProps,
  TextStyle,
} from 'react-native';
import { MAX_SCALE, useFontScale } from '@/lib/fontScale';

/**
 * Text and TextInput wrappers.
 *
 * - Native: the OS scales text; maxFontSizeMultiplier caps it at 150%.
 * - Web: font sizes and line heights are multiplied by the measured system
 *   scale (1 to 1.5), because React Native Web does not scale text itself.
 *   `maxScale` caps it for very large display numbers that would otherwise
 *   overflow their column.
 */
type ScaleCap = { maxScale?: number };

function scaleStyle(
  style: StyleProp<TextStyle> | undefined,
  factor: number,
  cap: number,
): StyleProp<TextStyle> | undefined {
  if (Platform.OS !== 'web' || factor <= 1 || !style) return style;
  const effective = Math.min(factor, cap);
  if (effective <= 1) return style;
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (!flat) return style;
  const next: { fontSize?: number; lineHeight?: number } = {};
  if (typeof flat.fontSize === 'number') {
    next.fontSize = Math.round(flat.fontSize * effective * 10) / 10;
  }
  if (typeof flat.lineHeight === 'number') {
    next.lineHeight = Math.round(flat.lineHeight * effective * 10) / 10;
  }
  if (Object.keys(next).length === 0) return style;
  return [style, next as TextStyle];
}

export function Text({
  style,
  maxFontSizeMultiplier = MAX_SCALE,
  maxScale = MAX_SCALE,
  ...rest
}: TextProps & ScaleCap) {
  const factor = useFontScale();
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={scaleStyle(style, factor, maxScale)}
    />
  );
}

export function TextInput({
  style,
  maxFontSizeMultiplier = MAX_SCALE,
  maxScale = MAX_SCALE,
  ...rest
}: TextInputProps & ScaleCap) {
  const factor = useFontScale();
  return (
    <RNTextInput
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={scaleStyle(style as StyleProp<TextStyle>, factor, maxScale)}
    />
  );
}
