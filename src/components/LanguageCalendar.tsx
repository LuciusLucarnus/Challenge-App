import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { todayKey } from '@/lib/date';
import {
  calendarCounts,
  calendarStates,
  courseDay,
  type CalendarDayState,
} from '@/lib/language';
import { useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

/**
 * Year band: one small cell per course day 1..365. Learned days are filled,
 * missed days carry the warning tone, today has a ring. Days without a word
 * yet stay faint and never look missed.
 */
export function LanguageCalendar({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const today = todayKey();
  const todayDay = courseDay(course.startDate, today);
  const states = calendarStates(course, today);
  const counts = calendarCounts(states);

  const cellStyle = (state: CalendarDayState) => {
    switch (state) {
      case 'learned':
        return { backgroundColor: colors.ok, borderColor: colors.ok };
      case 'missed':
        return { backgroundColor: colors.dangerSoft, borderColor: colors.danger };
      case 'today':
        return { backgroundColor: colors.customSoft, borderColor: colors.custom };
      case 'upcoming':
        return { backgroundColor: colors.surface2, borderColor: colors.border };
      default:
        return { backgroundColor: 'transparent', borderColor: colors.border };
    }
  };

  const legend: { key: string; label: string; style: object }[] = [
    {
      key: 'learned',
      label: t('languageLegendLearned'),
      style: { backgroundColor: colors.ok, borderColor: colors.ok },
    },
    {
      key: 'missed',
      label: t('languageLegendMissed'),
      style: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
    },
    {
      key: 'today',
      label: t('languageLegendToday'),
      style: { backgroundColor: colors.customSoft, borderColor: colors.custom },
    },
    {
      key: 'upcoming',
      label: t('languageLegendUpcoming'),
      style: { backgroundColor: colors.surface2, borderColor: colors.border },
    },
  ];

  return (
    <Card style={{ marginTop: 14 }} testID="language-calendar-card">
      <Text style={styles.title}>{t('languageCalendarTitle')}</Text>
      <View style={styles.legend} testID="language-calendar-legend">
        {legend.map((item) => (
          <View key={item.key} style={styles.legendItem}>
            <View style={[styles.legendDot, item.style]} />
            <Text style={styles.legendLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
      <View
        style={styles.grid}
        testID="language-calendar"
        accessible
        accessibilityLabel={t('languageCalendarA11y', {
          learned: counts.learned,
          missed: counts.missed,
          open: counts.open,
        })}
      >
        {states.map((state, index) => {
          const day = index + 1;
          const isToday = day === todayDay;
          return (
            <View
              key={day}
              testID={`language-cal-day-${day}`}
              style={[
                styles.cell,
                cellStyle(state),
                isToday && state !== 'today'
                  ? { borderColor: colors.custom, borderWidth: 1.5 }
                  : null,
              ]}
            />
          );
        })}
      </View>
      <Text style={styles.note}>{t('languageMissedNote')}</Text>
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    legend: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 10,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    legendDot: {
      width: 9,
      height: 9,
      borderRadius: 3,
      borderWidth: 1,
    },
    legendLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 3,
      marginTop: 14,
    },
    cell: {
      width: 10,
      height: 10,
      borderRadius: 3,
      borderWidth: 1,
    },
    note: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 12,
    },
  });
