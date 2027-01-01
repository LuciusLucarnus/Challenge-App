import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { escalationPlan } from '@/lib/escalation';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { EscalationConfig } from '@/lib/types';

/**
 * Preview of an escalation challenge before the start: a small curve of the
 * first days plus every day's goal as a number. Shows day 1 to 30 at most.
 */
export function EscalationPreview({
  config,
  days,
  unit,
}: {
  config: EscalationConfig;
  days: number;
  unit: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const count = Math.max(1, Math.min(30, Math.floor(days)));
  const goals = escalationPlan(config, count);
  const max = Math.max(...goals, 1);
  const fmt = (n: number) => formatNumber(n, lang);
  return (
    <View testID="esc-preview">
      <Text style={styles.title}>{t('escPreviewTitle', { n: count })}</Text>
      <Text style={styles.sub}>{t('escPreviewSub')}</Text>
      <View
        style={styles.chart}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="esc-preview-chart"
      >
        {goals.map((goal, i) => (
          <View key={i} style={styles.barCol}>
            <View
              style={[
                styles.bar,
                {
                  height: Math.max(3, Math.round((goal / max) * 56)),
                  backgroundColor: i === count - 1 ? colors.me : colors.meSoft,
                  borderColor: colors.meBorder,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{t('escDayShort', { n: 1 })}</Text>
        <Text style={styles.axisText}>{t('escDayShort', { n: count })}</Text>
      </View>
      <View style={styles.grid}>
        {goals.map((goal, i) => (
          <View key={i} style={styles.cell} testID={`esc-preview-day-${i + 1}`}>
            <Text style={styles.cellDay}>{t('escDayShort', { n: i + 1 })}</Text>
            <Text style={styles.cellValue} numberOfLines={1}>
              {fmt(goal)}
              {unit ? ` ${unit}` : ''}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '900',
    },
    sub: {
      color: colors.muted,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 3,
    },
    chart: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 3,
      height: 60,
      marginTop: 12,
    },
    barCol: {
      flex: 1,
      alignItems: 'stretch',
      justifyContent: 'flex-end',
    },
    bar: {
      borderWidth: 1,
      borderTopLeftRadius: radius.sm,
      borderTopRightRadius: radius.sm,
      borderBottomLeftRadius: 2,
      borderBottomRightRadius: 2,
    },
    axis: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 5,
    },
    axisText: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '700',
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginTop: 8,
      marginHorizontal: -4,
    },
    cell: {
      width: '33.33%',
      paddingHorizontal: 4,
      paddingVertical: 5,
    },
    cellDay: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '700',
      lineHeight: 14,
    },
    cellValue: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
      lineHeight: 19,
      fontVariant: ['tabular-nums'],
    },
  });
