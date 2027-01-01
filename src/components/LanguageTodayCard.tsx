import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Card } from '@/components/ui';
import { formatFullDate, todayKey } from '@/lib/date';
import {
  COURSE_DAYS,
  currentStreak,
  isGrowing,
  learnedCount,
  meaningIn,
  todayInfo,
  wordCount,
} from '@/lib/language';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

/**
 * "Heute" card of the secret language: the word of the day with pronunciation,
 * meaning and example. "Gelernt" counts today; missed days never come back.
 */
export function LanguageTodayCard({
  course,
  showOpen = false,
  showGrowing = true,
}: {
  course: LanguageCourse;
  /** Home only: link to the detail page with calendar, review and group. */
  showOpen?: boolean;
  /** Detail page shows the growing note above the card already. */
  showGrowing?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const router = useRouter();
  const { lang, learnLanguageToday } = useStore();
  const today = todayKey();
  const info = todayInfo(course, today);
  const me = course.members.find((member) => member.id === 'me');
  const learnedDays = me?.learnedDays ?? [];
  const learned = learnedCount(learnedDays);
  const streak = currentStreak(learnedDays, info.day);
  const available = wordCount(course.language);
  const growing = showGrowing && isGrowing(course.language);
  const shownDay = Math.min(COURSE_DAYS, Math.max(1, info.day));
  const finished = info.day > COURSE_DAYS;
  const notStarted = info.day < 1;

  const streakLabel =
    streak === 0
      ? t('languageStreakNone')
      : `${t('streak')}: ${streak === 1 ? t('streakDayOne') : t('streakDays', { n: streak })}`;

  return (
    <Card testID="language-today-card">
      <View style={styles.head}>
        <View style={styles.iconTile}>
          <Ionicons name="chatbubbles-outline" size={19} color={colors.custom} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker}>{t('languageWordOfDay')}</Text>
          <Text style={styles.courseTitle}>{course.title}</Text>
        </View>
      </View>

      {info.word ? (
        <>
          <View style={styles.dayRow}>
            <Text style={styles.dayText} testID="language-day">
              {t('languageDayOf', { n: shownDay })}
            </Text>
          </View>
          <Text style={styles.word} testID="language-word" accessibilityRole="header" maxScale={1.2}>
            {info.word.word}
          </Text>
          <View style={styles.pronPill}>
            <Text style={styles.pronText} testID="language-pron">
              {info.word.pron}
            </Text>
          </View>
          <Text style={styles.meaning} testID="language-meaning">
            {meaningIn(info.word, course.language, lang)}
          </Text>
          <View style={styles.exampleBox}>
            <Text style={styles.example} testID="language-example">
              {info.word.example}
            </Text>
          </View>

          {info.learned ? (
            <View
              style={styles.learnedBox}
              testID="language-learned"
              accessible
              accessibilityLabel={t('languageLearnedToday')}
            >
              <Ionicons name="checkmark-circle" size={21} color={colors.ok} />
              <Text style={styles.learnedText}>{t('languageLearnedToday')}</Text>
            </View>
          ) : (
            <Button
              label={t('languageLearnCta')}
              icon="checkmark"
              onPress={learnLanguageToday}
              testID="language-learn-cta"
              style={{ marginTop: 16 }}
            />
          )}

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="flame-outline" size={14} color={colors.muted} />
              <Text style={styles.metaText} testID="language-streak">
                {streakLabel}
              </Text>
            </View>
            {growing ? (
              <Text style={styles.growing} testID="language-growing">
                {t('languageGrowing', { n: available })}
              </Text>
            ) : null}
          </View>
        </>
      ) : finished ? (
        <View style={{ marginTop: 2 }} testID="language-done">
          <Text style={styles.stateTitle}>{t('languageDoneTitle')}</Text>
          <Text style={styles.stateBody}>{t('languageDoneBody', { n: learned })}</Text>
        </View>
      ) : notStarted ? (
        <View style={{ marginTop: 2 }} testID="language-not-started">
          <Text style={styles.stateTitle}>{t('languageBeforeTitle')}</Text>
          <Text style={styles.stateBody}>
            {t('languageBeforeBody', { date: formatFullDate(course.startDate, lang) })}
          </Text>
        </View>
      ) : (
        <View testID="language-pending">
          <View style={styles.dayRow}>
            <Text style={styles.dayText}>{t('languageDayOf', { n: shownDay })}</Text>
          </View>
          <Text style={styles.stateTitle}>{t('languagePendingTitle')}</Text>
          <Text style={styles.stateBody}>
            {t('languagePendingBody', { n: shownDay })}
          </Text>
          {growing ? (
            <Text style={styles.growing} testID="language-growing">
              {t('languageGrowing', { n: available })}
            </Text>
          ) : null}
        </View>
      )}

      {showOpen ? (
        <Pressable
          onPress={() => router.push('/language')}
          accessibilityRole="button"
          accessibilityLabel={t('languageOpen')}
          testID="language-open"
          style={({ pressed }) => [styles.openLink, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.openLinkText}>{t('languageOpen')}</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.muted} />
        </Pressable>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    iconTile: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.custom + '33',
    },
    kicker: {
      color: colors.custom,
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    courseTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
      marginTop: 1,
    },
    dayRow: {
      marginTop: 16,
    },
    dayText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
    word: {
      color: colors.text,
      fontSize: 44,
      fontWeight: '900',
      letterSpacing: -1.2,
      lineHeight: 50,
      marginTop: 2,
    },
    pronPill: {
      alignSelf: 'flex-start',
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: '100%',
    },
    pronText: {
      color: colors.custom,
      fontSize: 15.5,
      fontWeight: '700',
      letterSpacing: 0.2,
    },
    meaning: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '800',
      marginTop: 12,
      lineHeight: 27,
    },
    exampleBox: {
      marginTop: 10,
      borderLeftWidth: 2,
      borderLeftColor: colors.borderStrong,
      paddingLeft: 12,
    },
    example: {
      color: colors.muted,
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '500',
      fontStyle: 'italic',
    },
    learnedBox: {
      marginTop: 16,
      minHeight: 52,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.okBorder,
      backgroundColor: colors.okSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    learnedText: {
      color: colors.ok,
      fontSize: 16,
      fontWeight: '800',
    },
    metaRow: {
      marginTop: 12,
      gap: 4,
    },
    metaItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    metaText: {
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '700',
    },
    growing: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
    },
    stateTitle: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '900',
      marginTop: 14,
      letterSpacing: -0.3,
    },
    stateBody: {
      color: colors.muted,
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '500',
      marginTop: 6,
    },
    openLink: {
      minHeight: 48,
      marginTop: 8,
      marginBottom: -10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    openLinkText: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '700',
      textAlign: 'center',
      flexShrink: 1,
    },
  });
