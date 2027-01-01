import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { formatDay, todayKey } from '@/lib/date';
import { TKey } from '@/lib/i18n';
import { ME } from '@/lib/players';
import {
  buildChallengeSeries,
  SeriesMode,
  seriesStripDays,
  SeriesStripState,
} from '@/lib/series';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

const HINT_KEY: Record<SeriesMode, TKey> = {
  points: 'seriesHintPoints',
  penalty: 'seriesHintPenalty',
  checklist: 'seriesHintChecklist',
  entry: 'seriesHintEntry',
};

const STATE_KEY: Record<SeriesStripState, TKey> = {
  done: 'seriesStateDone',
  comeback: 'seriesStateComeback',
  missed: 'seriesStateMissed',
  open: 'seriesStateOpen',
  idle: 'seriesStateIdle',
};

/**
 * Series of one challenge: days in a row with the daily goal reached, the
 * best series and the latest comeback attempt. A 14 day strip shows the
 * rhythm; comeback days are marked in gold.
 */
export function SeriesCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const today = todayKey();
  const series = useMemo(() => buildChallengeSeries(challenge, ME, today), [challenge, today]);
  const strip = useMemo(() => seriesStripDays(series, today, 14), [series, today]);

  const currentText = t('streakDays', { n: series.current });
  const bestText = t('streakDays', { n: series.best });
  const lastComeback =
    series.comebacks.length > 0 ? series.comebacks[series.comebacks.length - 1] : null;
  const gapText =
    lastComeback && lastComeback.gap === 1
      ? t('seriesGapOne')
      : t('seriesGapMany', { n: lastComeback?.gap ?? 0 });

  const hasActivity = series.days.length > 0;

  return (
    <Card style={styles.card} testID="series-card">
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Ionicons name="flame-outline" size={17} color={colors.me} />
          <Text style={styles.title}>{t('seriesTitle')}</Text>
        </View>
        <Text style={styles.per}>{t('seriesPer')}</Text>
      </View>

      <View style={styles.grid}>
        <View
          style={styles.tile}
          testID="series-current"
          accessible
          accessibilityLabel={`${t('seriesCurrent')}: ${currentText}`}
        >
          <Text style={styles.tileLabel}>{t('seriesCurrent')}</Text>
          <Text style={styles.tileValue} maxScale={1.25}>
            {currentText}
          </Text>
        </View>
        <View
          style={styles.tile}
          testID="series-best"
          accessible
          accessibilityLabel={`${t('seriesBest')}: ${bestText}`}
        >
          <Text style={styles.tileLabel}>{t('seriesBest')}</Text>
          <Text style={styles.tileValue} maxScale={1.25}>
            {bestText}
          </Text>
        </View>
      </View>

      {hasActivity ? (
        <>
          <View style={styles.strip} testID="series-strip">
            {strip.map(({ day, state }) => (
              <View
                key={day}
                style={styles.stripCell}
                accessible
                accessibilityLabel={`${formatDay(day, lang)}: ${t(STATE_KEY[state])}`}
                testID={`series-dot-${day}-${state}`}
              >
                {state === 'comeback' ? (
                  <View style={[styles.dotRing, { borderColor: colors.gold }]}>
                    <View style={[styles.dotCore, { backgroundColor: colors.gold }]} />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.dot,
                      state === 'done' && { backgroundColor: colors.me, borderColor: colors.me },
                      state === 'missed' && {
                        backgroundColor: colors.surface3,
                        borderColor: colors.surface3,
                      },
                      state === 'open' && { borderColor: colors.meBorder },
                      state === 'idle' && { opacity: 0.4 },
                    ]}
                  />
                )}
              </View>
            ))}
          </View>
          <Text style={styles.stripCaption}>{t('seriesStripCaption')}</Text>
        </>
      ) : null}

      {lastComeback ? (
        <View style={styles.comeback} testID="series-comeback">
          <Ionicons name="return-up-back-outline" size={17} color={colors.gold} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.comebackTitle}>{t('seriesComebackTitle')}</Text>
            <Text style={styles.comebackText}>
              {t('seriesComebackLine', { day: formatDay(lastComeback.day, lang), gap: gapText })}
            </Text>
            {series.comebacks.length > 1 ? (
              <Text style={styles.comebackCount}>
                {t('seriesComebackCount', { n: series.comebacks.length })}
              </Text>
            ) : null}
          </View>
        </View>
      ) : series.current === 0 && hasActivity ? (
        <Text style={styles.paused} testID="series-paused">
          {t('seriesPausedHint')}
        </Text>
      ) : null}

      {!hasActivity ? (
        <Text style={styles.paused} testID="series-empty">
          {t('seriesStartHint')}
        </Text>
      ) : null}

      <Text style={styles.hint} testID="series-hint">
        {t(HINT_KEY[series.mode])}
      </Text>
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 14,
      padding: 16,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      rowGap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flexShrink: 1,
    },
    title: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
    },
    per: {
      color: colors.faint,
      fontSize: 12,
      fontWeight: '700',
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
      backgroundColor: colors.surface2,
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
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      gap: 2,
    },
    stripCell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      height: 22,
    },
    dot: {
      width: 11,
      height: 11,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: 'transparent',
    },
    dotRing: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dotCore: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    stripCaption: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '600',
      lineHeight: 15,
      marginTop: 6,
    },
    comeback: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 12,
      padding: 11,
      borderRadius: radius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    comebackTitle: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '800',
    },
    comebackText: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 2,
    },
    comebackCount: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
      lineHeight: 16,
      marginTop: 3,
    },
    paused: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 12,
    },
    hint: {
      color: colors.faint,
      fontSize: 11.5,
      fontWeight: '500',
      lineHeight: 16,
      marginTop: 10,
    },
  });
