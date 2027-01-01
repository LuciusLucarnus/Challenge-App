import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import type { TKey } from '@/lib/i18n';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { ChallengeType, Side } from '@/lib/types';

export type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/** Minimum touch target on every platform. */
export const MIN_TAP = 48;

export interface TypeMeta {
  icon: IoniconName;
  color: string;
  soft: string;
  titleKey: TKey;
  descKey: TKey;
  sampleKey: TKey;
}

function buildTypeMeta(colors: ThemeColors): Record<ChallengeType, TypeMeta> {
  return {
    points: {
      icon: 'flash',
      color: colors.me,
      soft: colors.meSoft,
      titleKey: 'typePoints',
      descKey: 'typeDescPoints',
      sampleKey: 'samplePoints',
    },
    money: {
      icon: 'trending-up',
      color: colors.ok,
      soft: colors.okSoft,
      titleKey: 'typeMoney',
      descKey: 'typeDescMoney',
      sampleKey: 'sampleMoney',
    },
    savings: {
      icon: 'wallet',
      color: colors.gold,
      soft: colors.goldSoft,
      titleKey: 'typeSavings',
      descKey: 'typeDescSavings',
      sampleKey: 'sampleSavings',
    },
    penalty: {
      icon: 'warning',
      color: colors.danger,
      soft: colors.dangerSoft,
      titleKey: 'typePenalty',
      descKey: 'typeDescPenalty',
      sampleKey: 'samplePenalty',
    },
    custom: {
      icon: 'flag',
      color: colors.custom,
      soft: colors.customSoft,
      titleKey: 'typeCustom',
      descKey: 'typeDescCustom',
      sampleKey: 'sampleCustom',
    },
  };
}

/** Theme-aware colors and icons for the five challenge types. */
export function useTypeMeta(): Record<ChallengeType, TypeMeta> {
  const colors = useColors();
  return useMemo(() => buildTypeMeta(colors), [colors]);
}

/** Themed text input base style. */
export function useInputStyle(): TextStyle {
  const colors = useColors();
  return useMemo<TextStyle>(
    () => ({
      minHeight: 50,
      minWidth: 0,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.borderInput,
      paddingHorizontal: 14,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 16,
      fontWeight: '600',
    }),
    [colors],
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        testID={testID}
        style={({ pressed }) => [styles.card, { backgroundColor: colors.surface }, style, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface }, style]}
      testID={testID}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

function buttonPalette(colors: ThemeColors): Record<ButtonVariant, { bg: string; fg: string; border: string }> {
  return {
    primary: { bg: colors.me, fg: colors.meText, border: colors.me },
    secondary: { bg: colors.surface2, fg: colors.text, border: colors.border },
    outline: { bg: 'transparent', fg: colors.text, border: colors.borderStrong },
    danger: {
      bg: colors.dangerSoft,
      fg: colors.danger,
      border: colors.dangerBorder,
    },
    ghost: { bg: 'transparent', fg: colors.muted, border: 'transparent' },
  };
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled,
  style,
  small,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: IoniconName;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const palette = buttonPalette(colors)[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={small ? 18 : 20} color={palette.fg} /> : null}
      <Text style={[styles.btnLabel, small && { fontSize: 14 }, { color: palette.fg }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Round icon button. The visual circle keeps the requested `size`, but the
 * touch target is never smaller than 48×48.
 */
export function IconButton({
  icon,
  onPress,
  color,
  size = 40,
  bg,
  borderColor,
  accessibilityLabel,
  disabled,
  testID,
}: {
  icon: IoniconName;
  onPress: () => void;
  color?: string;
  size?: number;
  bg?: string;
  borderColor?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const hit = Math.max(size, MIN_TAP);
  const circle = Math.min(size, hit);
  const fg = color ?? colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.iconHit,
        {
          width: hit,
          height: hit,
          opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <View
        style={{
          width: circle,
          height: circle,
          borderRadius: circle / 2,
          backgroundColor: bg ?? colors.surface2,
          borderWidth: 1,
          borderColor: borderColor ?? colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={Math.round(circle * 0.5)} color={fg} />
      </View>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  selectedTone = 'me',
  onPress,
  icon,
  style,
  testID,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  /** Accent for the selected state: lime (me) or blue (rival). */
  selectedTone?: 'me' | 'rival';
  onPress: () => void;
  icon?: IoniconName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const accent = selectedTone === 'rival' ? colors.rival : colors.me;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      aria-pressed={!!selected}
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? accent : colors.surface,
          borderColor: selected ? accent : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={16} color={selected ? colors.meText : colors.muted} />
      ) : null}
      <Text
        style={{
          color: selected ? colors.meText : colors.text,
          fontWeight: '700',
          fontSize: 14,
          flexShrink: 1,
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  testID,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.segWrap}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            testID={testID ? `${testID}-${o.value}` : undefined}
            aria-pressed={active}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.segItem,
              active && styles.segItemActive,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={[styles.segLabel, active && { color: colors.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Full-width radio option with a title and an optional description. Used for
 * tracking and proof settings. Touch target is at least 48 px high.
 */
export function ChoiceRow({
  title,
  desc,
  selected,
  onPress,
  disabled,
  testID,
}: {
  title: string;
  desc?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={desc ? `${title}. ${desc}` : title}
      aria-checked={selected}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.choice,
        selected && styles.choiceSelected,
        disabled && { opacity: 0.5 },
        pressed && !disabled && { opacity: 0.75 },
      ]}
    >
      <View style={[styles.choiceRadio, selected && styles.choiceRadioOn]}>
        {selected ? <View style={styles.choiceDot} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.choiceTitle}>{title}</Text>
        {desc ? <Text style={styles.choiceDesc}>{desc}</Text> : null}
      </View>
    </Pressable>
  );
}

// Switch geometry: the thumb rests exactly centred in the track on both ends.
const TRACK_W = 46;
const TRACK_H = 28;
const TRACK_BORDER = 2;
const TRACK_PAD = 2;
const THUMB = 20;
const THUMB_TRAVEL = TRACK_W - 2 * (TRACK_BORDER + TRACK_PAD) - THUMB;

/** Follows the OS "reduce motion" setting so the switch snaps instead of gliding. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduce(on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * Themed switch with a 48pt touch target. A spring glides the thumb between
 * both ends and cross-fades the colours; tapping again mid-flight retargets
 * from the live position. Pressing squashes the track slightly for instant
 * feedback.
 */
export function Toggle({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
  testID,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  const [press] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      progress.stopAnimation();
      progress.setValue(value ? 1 : 0);
      return;
    }
    const anim = Animated.spring(progress, {
      toValue: value ? 1 : 0,
      stiffness: 300,
      damping: 22,
      mass: 0.7,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, reduceMotion, value]);

  const setPressed = (next: boolean) => {
    // Never shrink while disabled, but always relax back when a press ends.
    if (disabled && next) return;
    if (reduceMotion) {
      press.setValue(next ? 1 : 0);
      return;
    }
    // Shrink quickly and almost critically damped; relax a little softer.
    Animated.spring(press, {
      toValue: next ? 1 : 0,
      stiffness: next ? 650 : 420,
      damping: next ? 36 : 30,
      mass: next ? 0.5 : 0.6,
      useNativeDriver: false,
    }).start();
  };

  const trackColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.surface2, colors.me],
    extrapolate: 'clamp',
  });
  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.borderStrong, colors.me],
    extrapolate: 'clamp',
  });
  const thumbColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.muted, colors.meText],
    extrapolate: 'clamp',
  });
  const thumbX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, THUMB_TRAVEL],
  });
  const scale = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] });

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      aria-checked={value}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      testID={testID}
      style={[styles.toggleHit, disabled && { opacity: 0.45 }]}
    >
      <Animated.View
        style={[
          styles.toggleTrack,
          { backgroundColor: trackColor, borderColor, transform: [{ scale }] },
        ]}
      >
        <Animated.View
          style={[
            styles.toggleThumb,
            { backgroundColor: thumbColor, transform: [{ translateX: thumbX }] },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

export function Avatar({
  name,
  side,
  size = 40,
}: {
  name: string;
  side: Side;
  size?: number;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const initial = (name.trim()[0] || '?').toUpperCase();
  const isMe = side === 'me';
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: isMe ? colors.me : colors.rivalSoft,
          borderColor: isMe ? colors.me : colors.rivalBorder,
        },
      ]}
    >
      <Text
        style={{
          color: isMe ? colors.meText : colors.rival,
          fontWeight: '900',
          fontSize: Math.round(size * 0.42),
        }}
        maxScale={1.2}
      >
        {initial}
      </Text>
    </View>
  );
}

export function TugBar({ meShare, height = 10 }: { meShare: number; height?: number }) {
  const colors = useColors();
  const share = Math.max(0, Math.min(1, Number.isFinite(meShare) ? meShare : 0.5));
  const both = share > 0.02 && share < 0.98;
  return (
    <View
      style={{
        height,
        borderRadius: height,
        backgroundColor: colors.surface3,
        overflow: 'hidden',
        flexDirection: 'row',
      }}
    >
      {share > 0 ? (
        <View
          style={{
            flex: share,
            backgroundColor: colors.me,
            borderTopRightRadius: both ? 3 : 0,
            borderBottomRightRadius: both ? 3 : 0,
          }}
        />
      ) : null}
      {share < 1 ? (
        <View
          style={{
            flex: 1 - share,
            backgroundColor: colors.rival,
            marginLeft: both ? 2 : 0,
          }}
        />
      ) : null}
    </View>
  );
}

export function TypeBadge({ type }: { type: ChallengeType }) {
  const t = useT();
  const meta = useTypeMeta()[type];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: meta.soft,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name={meta.icon} size={13} color={meta.color} />
      <Text
        style={{
          color: meta.color,
          fontSize: 11.5,
          fontWeight: '800',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
        }}
      >
        {t(meta.titleKey)}
      </Text>
    </View>
  );
}

export function SectionLabel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  const styles = useThemedStyles(makeStyles);
  return <Text style={[styles.sectionLabel, style]}>{children}</Text>;
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

export function Logo() {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          backgroundColor: colors.me,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="flash" size={19} color={colors.meText} />
      </View>
      <Text style={{ color: colors.text, fontSize: 19, fontWeight: '900', letterSpacing: 2.4 }} maxScale={1.25}>
        DUELL
      </Text>
      <View
        style={{
          paddingHorizontal: 7,
          paddingVertical: 3,
          borderRadius: 6,
          backgroundColor: colors.surface2,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text style={{ color: colors.muted, fontSize: 9.5, fontWeight: '800', letterSpacing: 1 }}>
          DEMO
        </Text>
      </View>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: IoniconName;
  title: string;
  text?: string;
  children?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 12 }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 22,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}
      >
        <Ionicons name={icon} size={28} color={colors.muted} />
      </View>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>
        {title}
      </Text>
      {text ? (
        <Text
          style={{ color: colors.muted, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 }}
        >
          {text}
        </Text>
      ) : null}
      {children ? <View style={{ marginTop: 18, alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  const t = useT();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.sheetRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={onClose}
          importantForAccessibility="no"
          accessible={false}
        />
        <View style={[styles.sheetPanel, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
          <View style={styles.sheetGrabber} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <IconButton
              icon="close"
              onPress={onClose}
              size={36}
              bg="transparent"
              borderColor="transparent"
              color={colors.muted}
              accessibilityLabel={t('close')}
            />
          </View>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: 6 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
    },
    btn: {
      minHeight: 52,
      borderRadius: radius.lg,
      borderWidth: 1,
      paddingHorizontal: 18,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    btnSmall: {
      minHeight: MIN_TAP,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radius.md,
    },
    btnLabel: {
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.2,
      textAlign: 'center',
      flexShrink: 1,
    },
    iconHit: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    chip: {
      minHeight: MIN_TAP,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    segWrap: {
      flexDirection: 'row',
      backgroundColor: colors.surface2,
      borderRadius: radius.md,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segItem: {
      flex: 1,
      minHeight: MIN_TAP,
      borderRadius: radius.sm + 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    segItemActive: {
      backgroundColor: colors.surface3,
    },
    segLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.muted,
      textAlign: 'center',
    },
    choice: {
      minHeight: MIN_TAP,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    choiceSelected: {
      backgroundColor: colors.meSoft,
      borderColor: colors.meBorder,
    },
    choiceRadio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    choiceRadioOn: {
      borderColor: colors.me,
    },
    choiceDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.me,
    },
    choiceTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 20,
    },
    choiceDesc: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 2,
    },
    toggleHit: {
      width: 56,
      height: MIN_TAP,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toggleTrack: {
      width: TRACK_W,
      height: TRACK_H,
      borderRadius: TRACK_H / 2,
      borderWidth: TRACK_BORDER,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: TRACK_PAD,
    },
    toggleThumb: {
      width: THUMB,
      height: THUMB,
      borderRadius: THUMB / 2,
    },
    avatar: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
    },
    sheetRoot: {
      flex: 1,
      justifyContent: 'flex-end',
      alignItems: 'center',
      backgroundColor: colors.backdrop,
    },
    sheetBackdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    sheetPanel: {
      width: '100%',
      maxWidth: 600,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 10,
      borderTopWidth: 1,
      borderColor: colors.border,
      maxHeight: '92%',
    },
    sheetGrabber: {
      alignSelf: 'center',
      width: 42,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      marginBottom: 8,
    },
    sheetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    sheetTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '900',
      flex: 1,
    },
    sectionLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    fieldLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      marginBottom: 8,
    },
  });
