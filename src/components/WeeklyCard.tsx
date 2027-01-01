import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { ShareableCard } from '@/components/ShareableCard';
import { Card } from '@/components/ui';
import { addDays, formatDay, todayKey } from '@/lib/date';
import { WEEKDAY_SHORT } from '@/lib/i18n';
import { weeklyRecap } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

/** Overview card: how many entries you and each rival logged since Monday. */
export function WeeklyCard() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { challenges, lang } = useStore();
  const t = useT();
  const today = todayKey();
  const recap = weeklyRecap(challenges, today);

  const rows = [
    {
      key: 'me',
      name: t('weeklyYou'),
      count: recap.meCount,
      color: colors.me,
    },
    ...recap.rivals.map((r) => ({
      key: r.name,
      name: r.name,
      count: r.count,
      color: colors.rival,
    })),
  ];
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((acc, r) => acc + r.count, 0);
  const weekdays = WEEKDAY_SHORT[lang];
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(recap.start, i));

  const countText = (n: number) =>
    n === 1 ? t('weeklyEntryOne') : t('weeklyEntries', { n });

  return (
    <ShareableCard
      fileName={`duell-wochenrueckblick-${today}`}
      testID="weekly-share-image"
      style={{ marginTop: 18 }}
    >
      <Card
        accessibilityLabel={
          total === 0
            ? `${t('weeklyTitle')} (${formatDay(recap.start, lang)} – ${formatDay(recap.end, lang)}). ${t('weeklyEmpty')}`
            : `${t('weeklyTitle')} (${formatDay(recap.start, lang)} – ${formatDay(recap.end, lang)}). ${rows
                .map((r) => `${r.name}: ${countText(r.count)}`)
                .join(', ')}`
        }
      >
        <View style={styles.head}>
        <View style={styles.titleRow}>
          <Ionicons name="stats-chart" size={16} color={colors.me} />
          <Text style={styles.title}>{t('weeklyTitle')}</Text>
        </View>
        <Text style={styles.range}>
          {formatDay(recap.start, lang)} – {formatDay(recap.end, lang)}
        </Text>
      </View>

      {total === 0 ? (
        <Text style={styles.empty}>{t('weeklyEmpty')}</Text>
      ) : (
        <View style={{ gap: 12, marginTop: 14 }}>
          {rows.map((row) => (
            <View key={row.key}>
              <View style={styles.rowHead}>
                <View style={[styles.dot, { backgroundColor: row.color }]} />
                <Text style={styles.name}>
                  {row.name}
                </Text>
                <Text style={[styles.count, { color: row.count > 0 ? colors.text : colors.faint }]}>
                  {countText(row.count)}
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(row.count > 0 ? 6 : 0, (row.count / max) * 100)}%`,
                      backgroundColor: row.color,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.weekStrip}>
        {days.map((day, i) => {
          const active = recap.meDays.includes(day);
          const isToday = day === today;
          const future = day > today;
          return (
            <View key={day} style={styles.dayCell}>
              <Text
                style={[
                  styles.dayLabel,
                  isToday && { color: colors.me, fontWeight: '900' },
                  future && { color: colors.faint },
                ]}
              >
                {weekdays[i]}
              </Text>
              <View
                style={[
                  styles.dayDot,
                  active && { backgroundColor: colors.me, borderColor: colors.me },
                  !active && isToday && { borderColor: colors.meBorder },
                  future && { opacity: 0.5 },
                ]}
              />
            </View>
          );
        })}
        </View>
      </Card>
    </ShareableCard>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    rowGap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  range: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '700',
  },
  empty: {
    color: colors.muted,
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 12,
  },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  count: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface3,
    overflow: 'hidden',
  },
  fill: {
    height: 7,
    borderRadius: radius.pill,
  },
  weekStrip: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 4,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  dayLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  dayDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surface3,
    borderWidth: 1.5,
    borderColor: colors.surface3,
  },
});
