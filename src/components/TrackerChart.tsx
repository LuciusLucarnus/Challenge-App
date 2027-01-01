import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Card, Segmented } from '@/components/ui';
import { addDays, daysBetween, shortDay } from '@/lib/date';
import { ME } from '@/lib/players';
import { formatAmount, formatNumber } from '@/lib/scoring';
import { buildChallengeSeries, ChallengeSeries } from '@/lib/series';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  buildTrackerHistory,
  TrackerPoint,
  TrackerRange,
} from '@/lib/trackerHistory';
import { Challenge } from '@/lib/types';

const PLOT_HEIGHT = 132;
const PAD_TOP = 18;
const PAD_BOTTOM = 10;
const PAD_X = 6;
const SERIES_BAND_HEIGHT = 20;

interface SeriesSlot {
  key: string;
  /** Longest run ending in this point (day) or inside the bucket (week). */
  run: number;
  achieved: boolean;
  comeback: boolean;
}

/** Maps the challenge series onto the points currently shown in the chart. */
function buildSeriesSlots(
  points: TrackerPoint[],
  unit: 'day' | 'week',
  series: ChallengeSeries,
): SeriesSlot[] {
  if (unit === 'day') {
    return points.map((p) => ({
      key: p.key,
      run: series.runByDay.get(p.start) ?? 0,
      achieved: series.daySet.has(p.start),
      comeback: series.comebackDays.has(p.start),
    }));
  }
  return points.map((p) => {
    let best = 0;
    let cur = 0;
    let prev: string | null = null;
    let achieved = false;
    let comeback = false;
    for (let d = p.start; d <= p.end; d = addDays(d, 1)) {
      if (series.daySet.has(d)) {
        achieved = true;
        cur = prev !== null && daysBetween(prev, d) === 1 ? cur + 1 : 1;
        if (cur > best) best = cur;
        prev = d;
      } else {
        prev = null;
        cur = 0;
      }
      if (series.comebackDays.has(d)) comeback = true;
    }
    return { key: p.key, run: best, achieved, comeback: comeback && achieved };
  });
}

/**
 * Series marks under the value line: one small bar per day (or week), taller
 * with a longer run and gold on a comeback day. Plain Views, same scale as
 * the value plot above.
 */
function SeriesBand({
  slots,
  unit,
  color,
  gold,
  idle,
  legend,
  legendWeek,
  comebackLabel,
}: {
  slots: SeriesSlot[];
  unit: 'day' | 'week';
  color: string;
  gold: string;
  idle: string;
  legend: string;
  legendWeek: string;
  comebackLabel: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const max = Math.max(1, ...slots.map((s) => s.run));
  return (
    <View style={styles.seriesWrap} testID="tracker-series-band">
      <View style={styles.seriesBars} pointerEvents="none">
        {slots.map((s) => (
          <View key={s.key} style={styles.seriesSlot}>
            <View
              style={[
                styles.seriesBar,
                {
                  height: s.run > 0 ? 4 + (s.run / max) * (SERIES_BAND_HEIGHT - 4) : 2,
                  backgroundColor: s.run > 0 ? (s.comeback ? gold : color) : idle,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.seriesLegendRow}>
        <Text style={styles.seriesLegend}>{unit === 'week' ? legendWeek : legend}</Text>
        <View style={styles.seriesLegendComeback}>
          <View style={[styles.seriesLegendDot, { backgroundColor: gold }]} />
          <Text style={styles.seriesLegend}>{comebackLabel}</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Small line plot drawn with plain Views: one point per day (or week for
 * long ranges), thin segments between the points and dots on days with
 * entries. No chart library, works on web and native.
 */
function LinePlot({
  points,
  max,
  color,
  lineColor,
  faintColor,
  maxLabel,
}: {
  points: TrackerPoint[];
  max: number;
  color: string;
  lineColor: string;
  faintColor: string;
  maxLabel: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const usableW = Math.max(1, width - PAD_X * 2);
  const usableH = PLOT_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const n = points.length;
  const coords = points.map((p, i) => ({
    p,
    x: PAD_X + (n <= 1 ? usableW / 2 : (i / (n - 1)) * usableW),
    y: PAD_TOP + usableH - (max > 0 ? Math.min(1, p.value / max) * usableH : 0),
  }));
  const segments: { key: string; left: number; top: number; width: number; angle: string }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1];
    const b = coords[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.5) continue;
    segments.push({
      key: `${points[i].key}-seg`,
      left: (a.x + b.x) / 2 - len / 2,
      top: (a.y + b.y) / 2 - 1,
      width: len,
      angle: `${Math.atan2(dy, dx)}rad`,
    });
  }
  return (
    <View
      style={styles.plot}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      testID="tracker-plot"
    >
      <View style={[styles.gridLine, { top: PAD_TOP, backgroundColor: lineColor }]} />
      <View style={[styles.gridLine, { top: PAD_TOP + usableH / 2, backgroundColor: lineColor }]} />
      <View style={[styles.gridLine, { top: PAD_TOP + usableH, backgroundColor: faintColor }]} />
      <Text style={styles.maxLabel} maxScale={1.2}>
        {maxLabel}
      </Text>
      {width > 0 ? (
        <>
          {segments.map((s) => (
            <View
              key={s.key}
              pointerEvents="none"
              style={[
                styles.segment,
                {
                  left: s.left,
                  top: s.top,
                  width: s.width,
                  backgroundColor: color,
                  transform: [{ rotateZ: s.angle }],
                },
              ]}
            />
          ))}
          {coords.map((c) =>
            c.p.count > 0 ? (
              <View
                key={`${c.p.key}-dot`}
                pointerEvents="none"
                style={[styles.dot, { left: c.x - 3, top: c.y - 3, backgroundColor: color }]}
              />
            ) : null,
          )}
        </>
      ) : null}
    </View>
  );
}

function StatTile({ label, value, testID }: { label: string; value: string; testID: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.tile} testID={testID} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue} maxScale={1.25}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Per-tracker history on the detail page: own value per day as a small line
 * with best value, 7 and 30 day averages and the number of entries. The
 * period can be 7 days, 30 days or the whole challenge. Checklists show
 * their completion rate instead. Fewer than two entries show a calm hint.
 */
export function TrackerChart({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const [range, setRange] = useState<TrackerRange>('30');
  const data = useMemo(
    () => buildTrackerHistory(challenge, ME, range),
    [challenge, range],
  );
  const series = useMemo(() => buildChallengeSeries(challenge, ME), [challenge]);
  const seriesSlots = useMemo(
    () => buildSeriesSlots(data.points, data.unit, series),
    [data.points, data.unit, series],
  );
  const checklist = data.checklist;

  const rangeText =
    range === '7' ? t('trackerRange7') : range === '30' ? t('trackerRange30') : t('trackerRangeAll');
  const bestText = data.best != null ? formatAmount(challenge, data.best, lang) : '–';
  const avg7Text = data.avg7 != null ? formatAmount(challenge, data.avg7, lang) : '–';
  const avg30Text = data.avg30 != null ? formatAmount(challenge, data.avg30, lang) : '–';
  const entriesText = formatNumber(data.entriesTotal, lang);

  const cardLabel = checklist
    ? `${t('trackerTitle')}. ${t('trackerRate')}: ${t('trackerRateValue', {
        pct: checklist.pct,
      })}. ${t('trackerRateDetail', { done: checklist.done, total: checklist.total })}.`
    : `${t('trackerA11y', {
        range: rangeText,
        best: bestText,
        avg7: avg7Text,
        avg30: avg30Text,
        entries: entriesText,
      })}`;

  return (
    <Card style={styles.card} testID="tracker-card" accessibilityLabel={cardLabel}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Ionicons
            name={checklist ? 'list-outline' : 'trending-up-outline'}
            size={17}
            color={colors.me}
          />
          <Text style={styles.title}>{t('trackerTitle')}</Text>
        </View>
        <Text style={styles.per}>
          {checklist
            ? t('trackerRate')
            : data.unit === 'week'
              ? t('trackerPerWeek')
              : t('trackerPerDay')}
        </Text>
      </View>

      {checklist ? (
        <View style={{ marginTop: 14 }} testID="tracker-rate">
          <View style={styles.rateHead}>
            <Text style={styles.ratePct} testID="tracker-rate-pct" maxScale={1.25}>
              {t('trackerRateValue', { pct: checklist.pct })}
            </Text>
            <Text style={styles.rateDetail}>
              {t('trackerRateDetail', { done: checklist.done, total: checklist.total })}
            </Text>
          </View>
          <View style={styles.rateTrack}>
            <View style={[styles.rateFill, { width: `${checklist.pct}%` }]} />
          </View>
          {checklist.done === 0 ? (
            <Text style={styles.hintText}>{t('trackerChecklistEmpty')}</Text>
          ) : null}
        </View>
      ) : data.entriesTotal === 0 ? (
        <View style={styles.hintBox} testID="tracker-empty">
          <Ionicons name="analytics-outline" size={18} color={colors.faint} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hintTitle}>{t('trackerEmptyTitle')}</Text>
            <Text style={styles.hintText}>{t('trackerEmptyText')}</Text>
          </View>
        </View>
      ) : (
        <>
          <View style={{ marginTop: 12 }}>
            <Segmented<TrackerRange>
              value={range}
              onChange={setRange}
              testID="tracker-range"
              options={[
                { value: '7', label: t('trackerRange7') },
                { value: '30', label: t('trackerRange30') },
                { value: 'all', label: t('trackerRangeAll') },
              ]}
            />
          </View>

          <View style={styles.statsGrid}>
            <StatTile label={t('trackerBest')} value={bestText} testID="tracker-stat-best" />
            <StatTile label={t('trackerAvg7')} value={avg7Text} testID="tracker-stat-avg7" />
            <StatTile label={t('trackerAvg30')} value={avg30Text} testID="tracker-stat-avg30" />
            <StatTile label={t('trackerEntries')} value={entriesText} testID="tracker-stat-entries" />
          </View>

          {data.entriesInRange >= 2 ? (
            <View style={{ marginTop: 14 }} testID="tracker-chart">
              <LinePlot
                points={data.points}
                max={Math.max(1, data.maxValue)}
                maxLabel={formatAmount(challenge, data.maxValue, lang)}
                color={colors.me}
                lineColor={colors.border}
                faintColor={colors.borderStrong}
              />
              <View style={styles.axisRow}>
                <Text style={styles.axisLabel}>{shortDay(data.from, lang)}</Text>
                <Text style={styles.axisLabel}>{shortDay(data.to, lang)}</Text>
              </View>
              <SeriesBand
                slots={seriesSlots}
                unit={data.unit}
                color={colors.me}
                gold={colors.gold}
                idle={colors.border}
                legend={t('trackerSeriesDays')}
                legendWeek={t('trackerSeriesWeek')}
                comebackLabel={t('trackerComebackShort')}
              />
            </View>
          ) : (
            <View style={styles.hintBox} testID="tracker-few">
              <Ionicons name="information-circle-outline" size={18} color={colors.gold} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.hintTitle}>{t('trackerFewTitle')}</Text>
                <Text style={styles.hintText}>{t('trackerFewText')}</Text>
              </View>
            </View>
          )}
        </>
      )}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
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
    statsGrid: {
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
    plot: {
      height: PLOT_HEIGHT,
      position: 'relative',
    },
    gridLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
    },
    maxLabel: {
      position: 'absolute',
      left: 0,
      top: 0,
      color: colors.faint,
      fontSize: 10.5,
      fontWeight: '700',
      lineHeight: 14,
      fontVariant: ['tabular-nums'],
    },
    segment: {
      position: 'absolute',
      height: 2,
      borderRadius: 1,
    },
    dot: {
      position: 'absolute',
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    axisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 4,
    },
    axisLabel: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '600',
      lineHeight: 15,
      fontVariant: ['tabular-nums'],
    },
    seriesWrap: {
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    seriesBars: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      height: SERIES_BAND_HEIGHT,
    },
    seriesSlot: {
      flex: 1,
      height: SERIES_BAND_HEIGHT,
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    seriesBar: {
      width: '60%',
      minWidth: 2,
      maxWidth: 10,
      borderRadius: 2,
    },
    seriesLegendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    seriesLegendComeback: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    seriesLegendDot: {
      width: 7,
      height: 7,
      borderRadius: 2,
    },
    seriesLegend: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '600',
      lineHeight: 15,
    },
    hintBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginTop: 14,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hintTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
    },
    hintText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 3,
    },
    rateHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      flexWrap: 'wrap',
      gap: 8,
      rowGap: 2,
    },
    ratePct: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.5,
      fontVariant: ['tabular-nums'],
      lineHeight: 36,
    },
    rateDetail: {
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '700',
      flexShrink: 1,
    },
    rateTrack: {
      height: 8,
      marginTop: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface3,
      overflow: 'hidden',
    },
    rateFill: {
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.me,
    },
  });
