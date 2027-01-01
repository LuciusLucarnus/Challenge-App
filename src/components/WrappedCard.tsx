import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { formatDay } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';
import {
  wrappedAmount,
  wrappedMilestoneText,
  WrappedCardKind,
  WrappedPalette,
  WrappedStats,
} from '@/lib/wrapped';

/**
 * Free Challenge Wrapped card: the headline number, achieved days, best
 * streak, biggest milestone and, for film challenges, the clip count. Uses
 * the active color scheme and is made to be shared as an image.
 */
export function WrappedCard({ challenge, stats }: { challenge: Challenge; stats: WrappedStats }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const title = loc(challenge.title, lang);
  const numberText = wrappedAmount(challenge, stats.number, t, lang);
  const milestone = wrappedMilestoneText(challenge, stats, t, lang);
  const streakText =
    stats.bestStreak === 1 ? t('streakDayOne') : t('streakDays', { n: stats.bestStreak });
  const clipsLine =
    stats.clips !== null
      ? ` ${t('wrappedClipsLabel')}: ${stats.clips} ${t('wrappedClipsSub', {
          total: stats.clipTotal ?? 0,
        })}.`
      : '';
  const a11y = `${t('wrappedTitle')}: ${title}. ${t('wrappedNumberLabel')}: ${numberText}. ${t(
    'wrappedAchievedLabel',
  )}: ${stats.achievedDays} ${t('wrappedAchievedSub', {
    total: stats.totalDays,
  })}. ${t('wrappedStreakLabel')}: ${streakText}. ${t('wrappedMilestoneLabel')}: ${milestone}.${clipsLine}`;

  return (
    <View style={styles.card} testID="wrapped-card" accessible accessibilityLabel={a11y}>
      <View style={styles.glow} pointerEvents="none" />
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Ionicons name="flash" size={14} color={colors.meText} />
          </View>
          <Text style={styles.brand} maxScale={1.25}>
            DUELL
          </Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('wrappedBadge')}</Text>
        </View>
      </View>

      <Text style={styles.title} maxScale={1.25}>
        {title}
      </Text>
      <Text style={styles.kicker}>{t('wrappedNumberLabel')}</Text>
      <Text style={styles.number} maxScale={1.1} testID="wrapped-card-number">
        {numberText}
      </Text>

      <View style={styles.grid}>
        <View style={styles.tile} testID="wrapped-card-days">
          <Text style={styles.tileLabel}>{t('wrappedAchievedLabel')}</Text>
          <Text style={styles.tileValue} maxScale={1.2}>
            {formatNumber(stats.achievedDays, lang)}
          </Text>
          <Text style={styles.tileSub}>{t('wrappedAchievedSub', { total: stats.totalDays })}</Text>
        </View>
        <View style={styles.tile} testID="wrapped-card-streak">
          <Text style={styles.tileLabel}>{t('wrappedStreakLabel')}</Text>
          <Text style={styles.tileValue} maxScale={1.2}>
            {streakText}
          </Text>
          <Text style={styles.tileSub}>{t('wrappedStreakSub')}</Text>
        </View>
        <View style={[styles.tile, styles.tileWide]} testID="wrapped-card-milestone">
          <Text style={styles.tileLabel}>{t('wrappedMilestoneLabel')}</Text>
          <Text style={styles.tileValue} maxScale={1.2}>
            {milestone}
          </Text>
        </View>
        {stats.clips !== null ? (
          <View style={[styles.tile, styles.tileWide]} testID="wrapped-card-clips">
            <Text style={styles.tileLabel}>{t('wrappedClipsLabel')}</Text>
            <Text style={styles.tileValue} maxScale={1.2}>
              {formatNumber(stats.clips, lang)}
            </Text>
            <Text style={styles.tileSub}>
              {t('wrappedClipsSub', { total: stats.clipTotal ?? 0 })}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        <View style={styles.footerRule} />
        <Text style={styles.footerText}>
          {t('shareMadeWith')} · {stats.year}
        </Text>
      </View>
    </View>
  );
}

/**
 * One card of the premium Wrapped deck. The card brings its own dark palette
 * in light and dark mode and can show one of the user's photos behind the text.
 */
export function WrappedPremiumCard({
  challenge,
  stats,
  kind,
  palette,
  photo,
}: {
  challenge: Challenge;
  stats: WrappedStats;
  kind: WrappedCardKind;
  palette: WrappedPalette;
  photo?: string;
}) {
  const styles = useThemedStyles(makePremiumStyles);
  const { lang } = useStore();
  const t = useT();
  const title = loc(challenge.title, lang);
  const numberText = wrappedAmount(challenge, stats.number, t, lang);
  const milestone = wrappedMilestoneText(challenge, stats, t, lang);

  let kicker = '';
  let value = '';
  let sub = '';
  let valueSize = 64;
  switch (kind) {
    case 'days':
      kicker = t('wrappedAchievedLabel');
      value = formatNumber(stats.achievedDays, lang);
      sub = t('wrappedAchievedSub', { total: stats.totalDays });
      break;
    case 'streak':
      kicker = t('wrappedStreakLabel');
      value = formatNumber(stats.bestStreak, lang);
      sub = t('wrappedStreakSub');
      break;
    case 'milestone':
      kicker = t('wrappedMilestoneLabel');
      value = milestone;
      valueSize = 30;
      sub = title;
      break;
    case 'number':
      kicker = t('wrappedNumberLabel');
      value = numberText;
      valueSize = 50;
      sub = title;
      break;
    case 'clips':
      kicker = t('wrappedClipsLabel');
      value = formatNumber(stats.clips ?? 0, lang);
      sub = t('wrappedClipsSub', { total: stats.clipTotal ?? 0 });
      break;
    case 'closing':
      kicker = t('wrappedCardClosingText');
      value = t('wrappedCardClosingTitle', { title });
      valueSize = 30;
      sub = `${t('shareMadeWith')} · ${stats.year}`;
      break;
    default:
      break;
  }

  const a11y =
    kind === 'cover'
      ? `${t('wrappedBadge')} ${stats.year}: ${title}`
      : kind === 'closing'
        ? `${value} ${kicker}`
        : `${kicker}: ${value}. ${sub}`;

  return (
    <View
      style={[styles.card, { backgroundColor: palette.bg }]}
      testID={`wrapped-premium-card-${kind}`}
      accessible
      accessibilityLabel={a11y}
    >
      {photo ? (
        <>
          <Image
            source={{ uri: photo }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <View style={styles.photoShade} />
        </>
      ) : null}
      <View style={[styles.blobBig, { backgroundColor: palette.accent }]} pointerEvents="none" />
      <View style={[styles.blobSmall, { backgroundColor: palette.accent }]} pointerEvents="none" />

      <View style={styles.top}>
        <Text style={[styles.brand, { color: palette.text }]} maxScale={1}>
          DUELL
        </Text>
        <View style={[styles.badge, { backgroundColor: palette.surface, borderColor: palette.accent }]}>
          <Text style={[styles.badgeText, { color: palette.accent }]} maxScale={1}>
            {kind === 'cover' ? t('wrappedBadge') : String(stats.year)}
          </Text>
        </View>
      </View>

      {kind === 'cover' ? (
        // The share cards keep their type size to hold the 4:5 frame together
        // at large system text; the accessible label carries every value.
        <View style={styles.body}>
          <Text style={[styles.kicker, { color: palette.accent }]} maxScale={1}>
            {t('wrappedCardCoverKicker').toUpperCase()}
          </Text>
          <Text style={[styles.coverYear, { color: palette.accent }]} maxScale={1}>
            {stats.year}
          </Text>
          <Text style={[styles.coverTitle, { color: palette.text }]} maxScale={1}>
            {title}
          </Text>
          <Text style={[styles.coverRange, { color: palette.muted }]} maxScale={1}>
            {formatDay(challenge.startDate, lang)} – {formatDay(challenge.endDate, lang)}
          </Text>
        </View>
      ) : (
        <View style={styles.body}>
          <Text style={[styles.kicker, { color: palette.accent }]} maxScale={1.1}>
            {kicker.toUpperCase()}
          </Text>
          <Text
            style={[
              styles.value,
              { color: palette.text, fontSize: valueSize, lineHeight: Math.round(valueSize * 1.08) },
            ]}
            maxScale={1.05}
            numberOfLines={kind === 'closing' ? 3 : 2}
            testID={`wrapped-premium-value-${kind}`}
          >
            {value}
          </Text>
          <Text style={[styles.sub, { color: palette.muted }]} maxScale={1.1}>
            {sub}
          </Text>
        </View>
      )}

      <View style={styles.footer}>
        <View style={[styles.rule, { backgroundColor: palette.muted }]} />
        <Text style={[styles.footerText, { color: palette.muted }]} maxScale={1}>
          {t('shareMadeWith')}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      overflow: 'hidden',
    },
    glow: {
      position: 'absolute',
      right: -60,
      top: -70,
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: colors.coralSoft,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    logo: {
      width: 24,
      height: 24,
      borderRadius: 7,
      backgroundColor: colors.me,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brand: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '900',
      letterSpacing: 2,
    },
    badge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.coralSoft,
      borderWidth: 1,
      borderColor: colors.coralBorder,
    },
    badgeText: {
      color: colors.coral,
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 1,
    },
    title: {
      color: colors.text,
      fontSize: 19,
      fontWeight: '800',
      lineHeight: 25,
      marginTop: 16,
    },
    kicker: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      marginTop: 14,
    },
    number: {
      color: colors.text,
      fontSize: 40,
      fontWeight: '900',
      letterSpacing: -1.2,
      lineHeight: 46,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 14,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '44%',
      minHeight: 88,
      backgroundColor: colors.surface2,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      justifyContent: 'space-between',
      gap: 4,
    },
    tileWide: {
      flexBasis: '100%',
      minHeight: 0,
    },
    tileLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    tileValue: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '900',
      letterSpacing: -0.2,
      lineHeight: 25,
      fontVariant: ['tabular-nums'],
    },
    tileSub: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 17,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 16,
    },
    footerRule: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    footerText: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
  });

const makePremiumStyles = (_colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      width: '100%',
      aspectRatio: 4 / 5,
      borderRadius: 28,
      padding: 22,
      overflow: 'hidden',
      justifyContent: 'space-between',
    },
    photo: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100%',
      height: '100%',
    },
    photoShade: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(4,6,10,0.58)',
    },
    blobBig: {
      position: 'absolute',
      right: -70,
      top: -90,
      width: 230,
      height: 230,
      borderRadius: 115,
      opacity: 0.16,
    },
    blobSmall: {
      position: 'absolute',
      left: -60,
      bottom: -70,
      width: 190,
      height: 190,
      borderRadius: 95,
      opacity: 0.1,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    brand: {
      fontSize: 14,
      fontWeight: '900',
      letterSpacing: 2.6,
    },
    badge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    badgeText: {
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 1,
    },
    body: {
      flex: 1,
      justifyContent: 'center',
      gap: 6,
    },
    kicker: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.4,
    },
    value: {
      fontWeight: '900',
      letterSpacing: -1.4,
      fontVariant: ['tabular-nums'],
    },
    sub: {
      fontSize: 15,
      fontWeight: '700',
      lineHeight: 21,
    },
    coverYear: {
      fontSize: 74,
      fontWeight: '900',
      letterSpacing: -2,
      lineHeight: 80,
      fontVariant: ['tabular-nums'],
    },
    coverTitle: {
      fontSize: 25,
      fontWeight: '900',
      letterSpacing: -0.4,
      lineHeight: 30,
    },
    coverRange: {
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 2,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    rule: {
      flex: 1,
      height: 1,
      opacity: 0.45,
    },
    footerText: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
  });
