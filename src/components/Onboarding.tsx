import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IoniconName } from '@/components/ui';
import { TKey } from '@/lib/i18n';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

/** First-start onboarding: three short cards, shown once and stored locally. */
export function Onboarding() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { completeOnboarding } = useStore();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const slides: { icon: IoniconName; color: string; soft: string; titleKey: TKey; bodyKey: TKey }[] = [
    {
      icon: 'trophy',
      color: colors.coral,
      soft: colors.coralSoft,
      titleKey: 'ob1Title',
      bodyKey: 'ob1Body',
    },
    {
      icon: 'add-circle',
      color: colors.me,
      soft: colors.meSoft,
      titleKey: 'ob2Title',
      bodyKey: 'ob2Body',
    },
    {
      icon: 'camera',
      color: colors.rival,
      soft: colors.rivalSoft,
      titleKey: 'ob3Title',
      bodyKey: 'ob3Body',
    },
  ];
  const slide = slides[index];
  const last = index === slides.length - 1;

  return (
    <View
      testID="onboarding"
      accessibilityViewIsModal
      style={[
        styles.root,
        {
          paddingTop: insets.top + 12,
          paddingBottom: Math.max(insets.bottom, 16) + 12,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={styles.step}>
          {t('onboardingStep', { n: index + 1, total: slides.length })}
        </Text>
        <Pressable
          onPress={completeOnboarding}
          accessibilityRole="button"
          accessibilityLabel={t('onboardingSkip')}
          testID="onboarding-skip"
          style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.skip}>{t('onboardingSkip')}</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={[styles.iconCircle, { backgroundColor: slide.soft }]}>
          <Ionicons name={slide.icon} size={54} color={slide.color} />
        </View>
        <Text style={styles.title} testID="onboarding-title">
          {t(slide.titleKey)}
        </Text>
        <Text style={styles.text}>{t(slide.bodyKey)}</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {slides.map((s, i) => (
            <View
              key={s.titleKey}
              style={[styles.dot, i === index && styles.dotActive]}
            />
          ))}
        </View>
        <Button
          label={last ? t('onboardingStart') : t('onboardingNext')}
          icon={last ? 'checkmark' : 'arrow-forward'}
          onPress={() => (last ? completeOnboarding() : setIndex(index + 1))}
          testID="onboarding-next"
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
    zIndex: 20,
    elevation: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  skipBtn: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    marginRight: -8,
  },
  skip: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 12,
  },
  iconCircle: {
    width: 122,
    height: 122,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginTop: 26,
  },
  text: {
    color: colors.muted,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 310,
  },
  footer: {
    gap: 18,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface3,
  },
  dotActive: {
    width: 24,
    backgroundColor: colors.me,
  },
});
