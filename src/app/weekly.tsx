import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, IconButton, SectionLabel } from '@/components/ui';
import { addDays, formatDay, todayKey } from '@/lib/date';
import { useFontScale } from '@/lib/fontScale';
import { loc } from '@/lib/i18n';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  buildWeeklyReport,
  shiftWeek,
  weekRangeOf,
  WeeklyReport,
} from '@/lib/weeklyReport';

function bestDetail(report: WeeklyReport, t: ReturnType<typeof useT>): string {
  const best = report.bestChallenge;
  if (!best) return '';
  return best.days > 0
    ? best.days === 1
      ? t('streakDayOne')
      : t('streakDays', { n: best.days })
    : t('weeklyEntries', { n: best.entries });
}

/**
 * Weekly review: completed days, best challenge, longest series and
 * comeback attempts of one week. Opens from the Sunday notification and
 * from the start page. Past weeks stay readable.
 */
export default function WeeklyScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const fontScale = useFontScale();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { challenges, lang } = useStore();
  const today = todayKey();
  const currentStart = weekRangeOf(today).start;
  const [weekStart, setWeekStart] = useState(currentStart);
  const range = useMemo(
    () => ({ start: weekStart, end: addDays(weekStart, 6) }),
    [weekStart],
  );
  const report = useMemo(
    () => buildWeeklyReport(challenges, range, today),
    [challenges, range, today],
  );
  const atCurrent = weekStart === currentStart;

  const go = (delta: number) => {
    const next = shiftWeek(range, delta);
    if (next.start > currentStart) return;
    setWeekStart(next.start);
  };

  const rangeText = `${formatDay(report.start, lang)} – ${formatDay(report.end, lang)}`;
  const daysText =
    report.achievedDays === 1
      ? t('weeklyDoneDaysOne')
      : t('weeklyDoneDaysMany', { n: report.achievedDays });
  const longestText =
    report.longestSeries === 1
      ? t('streakDayOne')
      : t('streakDays', { n: report.longestSeries });
  const best = report.bestChallenge;
  const bestTitle = best ? loc(best.challenge.title, lang) : '';
  const summary = best
    ? t('weeklySummary', {
        days: daysText,
        series: longestText,
        best: `${bestTitle} (${bestDetail(report, t)})`,
      })
    : t('weeklySummaryEmpty');

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 10,
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton
            icon="chevron-back"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
            accessibilityLabel={t('back')}
            testID="weekly-back"
          />
        </View>

        <Text style={[styles.h1, fontScale > 1.25 && { fontSize: 26 }]}>{t('weeklyTitle')}</Text>
        <Text style={styles.sub}>{t('weeklyReviewSub')}</Text>

        <View style={styles.navRow}>
          <IconButton
            icon="chevron-back"
            size={34}
            onPress={() => go(-1)}
            color={colors.text}
            bg="transparent"
            borderColor="transparent"
            accessibilityLabel={t('weeklyPrevWeek')}
            testID="weekly-prev"
          />
          <Text style={styles.rangeLabel} testID="weekly-range">
            {rangeText}
          </Text>
          <IconButton
            icon="chevron-forward"
            size={34}
            onPress={() => go(1)}
            disabled={atCurrent}
            color={colors.text}
            bg="transparent"
            borderColor="transparent"
            accessibilityLabel={t('weeklyNextWeek')}
            testID="weekly-next"
          />
        </View>

        <View style={styles.summaryBox}>
          <Text style={styles.summary} testID="weekly-summary">
            {summary}
          </Text>
        </View>

        <View style={styles.grid}>
          <View
            style={styles.tile}
            testID="weekly-days"
            accessible
            accessibilityLabel={`${t('weeklyDaysLabel')}: ${report.achievedDays}`}
          >
            <Text style={styles.tileLabel}>{t('weeklyDaysLabel')}</Text>
            <Text style={styles.tileValue} maxScale={1.25}>
              {report.achievedDays}
            </Text>
          </View>
          <View
            style={styles.tile}
            testID="weekly-longest"
            accessible
            accessibilityLabel={`${t('weeklyLongestLabel')}: ${longestText}`}
          >
            <Text style={styles.tileLabel}>{t('weeklyLongestLabel')}</Text>
            <Text style={styles.tileValue} maxScale={1.25}>
              {longestText}
            </Text>
          </View>
        </View>

        <View style={styles.bestBox} testID="weekly-best">
          <View style={styles.bestIcon}>
            <Ionicons name="trophy-outline" size={18} color={colors.gold} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.bestLabel}>{t('weeklyBestLabel')}</Text>
            <Text style={styles.bestValue}>{bestTitle || '–'}</Text>
          </View>
          {best ? <Text style={styles.bestPill}>{bestDetail(report, t)}</Text> : null}
        </View>

        {report.rows.length === 0 ? (
          <Card style={styles.emptyCard} testID="weekly-empty">
            <Text style={styles.emptyText}>{t('weeklyEmpty')}</Text>
          </Card>
        ) : (
          <>
            {report.comebacks.length > 0 ? (
              <>
                <SectionLabel style={styles.sectionLabel}>
                  {t('weeklyComebacksTitle')}
                </SectionLabel>
                <Card style={styles.listCard} testID="weekly-comebacks">
                  {report.comebacks.map((cb, i) => (
                    <View
                      key={`${cb.challenge.id}-${cb.day}`}
                      style={[
                        styles.comebackRow,
                        i < report.comebacks.length - 1 && styles.rowBorder,
                      ]}
                      testID={`weekly-comeback-${i}`}
                    >
                      <Ionicons name="return-up-back-outline" size={17} color={colors.gold} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowTitle}>{loc(cb.challenge.title, lang)}</Text>
                        <Text style={styles.rowSub}>
                          {t('seriesComebackLine', {
                            day: formatDay(cb.day, lang),
                            gap:
                              cb.gap === 1
                                ? t('seriesGapOne')
                                : t('seriesGapMany', { n: cb.gap }),
                          })}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Card>
              </>
            ) : null}

            <SectionLabel style={styles.sectionLabel}>{t('weeklyByChallenge')}</SectionLabel>
            <Card style={styles.listCard} testID="weekly-rows">
              {report.rows.map((row, i) => {
                const title = loc(row.challenge.title, lang);
                const rowDays =
                  row.days === 1
                    ? t('weeklyDoneDaysOne')
                    : t('weeklyDoneDaysMany', { n: row.days });
                const series = t('weeklyRowSeries', {
                  value:
                    row.currentSeries === 1
                      ? t('streakDayOne')
                      : t('streakDays', { n: row.currentSeries }),
                });
                return (
                  <Pressable
                    key={row.challenge.id}
                    onPress={() =>
                      router.push({
                        pathname: '/challenge/[id]',
                        params: { id: row.challenge.id },
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${title}: ${rowDays}, ${series}`}
                    testID={`weekly-row-${row.challenge.id}`}
                    style={({ pressed }) => [
                      styles.row,
                      i < report.rows.length - 1 && styles.rowBorder,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle}>{title}</Text>
                      <Text style={styles.rowSub}>
                        {rowDays} · {series}
                      </Text>
                    </View>
                    {row.comeback ? (
                      <View style={styles.comebackBadge}>
                        <Ionicons name="return-up-back-outline" size={12} color={colors.gold} />
                        <Text style={styles.comebackBadgeText}>
                          {t('trackerComebackShort')}
                        </Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                  </Pressable>
                );
              })}
            </Card>
          </>
        )}

        <Text style={styles.footHint}>{t('weeklyFootHint')}</Text>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 6,
    },
    h1: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    sub: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '500',
      marginTop: 4,
    },
    navRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
    },
    rangeLabel: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
      textAlign: 'center',
    },
    summaryBox: {
      marginTop: 8,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
    },
    summary: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
      lineHeight: 20,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 64,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'space-between',
      gap: 4,
    },
    tileLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      lineHeight: 15,
    },
    tileValue: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
      lineHeight: 22,
    },
    bestBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 8,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bestIcon: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: colors.goldSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bestLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      lineHeight: 15,
    },
    bestValue: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 20,
      marginTop: 2,
    },
    bestPill: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '800',
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    sectionLabel: {
      marginTop: 22,
      marginBottom: 8,
    },
    listCard: {
      paddingVertical: 2,
      paddingHorizontal: 0,
      borderRadius: 20,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 56,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
    rowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    rowTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 19,
    },
    rowSub: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 17,
      marginTop: 2,
    },
    comebackRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingHorizontal: 13,
      paddingVertical: 11,
    },
    comebackBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    comebackBadgeText: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '800',
    },
    emptyCard: {
      marginTop: 14,
    },
    emptyText: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
    },
    footHint: {
      color: colors.faint,
      fontSize: 11.5,
      fontWeight: '500',
      lineHeight: 16,
      marginTop: 14,
    },
  });
