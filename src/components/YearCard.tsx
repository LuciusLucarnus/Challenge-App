import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { monthName } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { YearRecap } from '@/lib/yearRecap';

/**
 * Shareable "Dein Jahr" card: entries, longest streak, most active challenge,
 * best month and a one-sentence summary. Uses the active color scheme.
 */
export function YearCard({ recap }: { recap: YearRecap }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const { year, totalEntries, longestStreak, mostActive, bestMonth } = recap;

  // Empty years are handled by the screen with an empty hint, never with zeros.
  if (totalEntries === 0 || !mostActive || !bestMonth) return null;

  const challengeTitle = loc(mostActive.challenge.title, lang);
  const monthLabel = monthName(bestMonth.month, lang);
  const streakText =
    longestStreak === 1 ? t('streakDayOne') : t('streakDays', { n: longestStreak });
  const countText = (n: number) =>
    n === 1 ? t('weeklyEntryOne') : t('weeklyEntries', { n });
  const summary = `${t('yearSummary', {
    year,
    entries: totalEntries,
    streak: streakText,
    challenge: challengeTitle,
  })}.`;
  const a11y = t('yearA11y', {
    year,
    entries: totalEntries,
    streak: streakText,
    challenge: challengeTitle,
    month: monthLabel,
  });

  return (
    <View style={styles.card} testID="year-card" accessible accessibilityLabel={a11y}>
      <View style={styles.glow} pointerEvents="none" />
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Ionicons name="flash" size={15} color={colors.meText} />
          </View>
          <Text style={styles.brand} maxScale={1.25}>
            DUELL
          </Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('yearBadge')}</Text>
        </View>
      </View>

      <Text style={styles.year} maxScale={1.3}>
        {t('yearTitle', { year })}
      </Text>
      <Text style={styles.summary}>{summary}</Text>

      <View style={styles.grid}>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t('yearEntries')}</Text>
          <Text style={styles.tileValueBig} maxScale={1.25}>
            {formatNumber(totalEntries, lang)}
          </Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t('yearLongestStreak')}</Text>
          <Text style={styles.tileValue} maxScale={1.25}>
            {streakText}
          </Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t('yearMostActive')}</Text>
                    <Text style={styles.tileValue} maxScale={1.25}>
            {challengeTitle}
          </Text>
          <Text style={styles.tileSub}>{countText(mostActive.count)}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t('yearBestMonth')}</Text>
                    <Text style={styles.tileValue} maxScale={1.25}>
            {monthLabel}
          </Text>
          <Text style={styles.tileSub}>{countText(bestMonth.count)}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.footerRule} />
        <Text style={styles.footerText}>
          {t('yearCardFooter')} · {year}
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
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    year: {
      color: colors.text,
      fontSize: 28,
      fontWeight: '900',
      letterSpacing: -0.6,
      marginTop: 16,
    },
    summary: {
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '500',
      lineHeight: 19.5,
      marginTop: 8,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 16,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '44%',
      minHeight: 92,
      backgroundColor: colors.surface2,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      justifyContent: 'space-between',
      gap: 6,
    },
    tileLabel: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    tileValue: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    tileValueBig: {
      color: colors.text,
      fontSize: 36,
      fontWeight: '900',
      letterSpacing: -1,
      fontVariant: ['tabular-nums'],
      lineHeight: 40,
    },
    tileSub: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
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
