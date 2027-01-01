import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { ShareableCard } from '@/components/ShareableCard';
import { Button, SectionLabel } from '@/components/ui';
import { todayKey } from '@/lib/date';
import {
  currentStreak,
  languageMeta,
  learnedCount,
  shareMessage,
  todayInfo,
} from '@/lib/language';
import { shareText } from '@/lib/shareText';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

/**
 * Spoiler-free card: shows the day, the streak and the progress, never the
 * word, its pronunciation, its meaning or the example sentence.
 */
export function LanguageShareCard({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang } = useStore();
  const today = todayKey();
  const info = todayInfo(course, today);
  const me = course.members.find((member) => member.id === 'me');
  const streak = currentStreak(me?.learnedDays ?? [], info.day);
  const learned = learnedCount(me?.learnedDays ?? []);
  const languageName = t(course.language === 'es' ? 'languageNameEs' : 'languageNameEn');
  const native = languageMeta(course.language).native;

  return (
    <View style={styles.card} testID="language-share-card">
      <View style={styles.top}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons name="flash" size={14} color={colors.meText} />
          </View>
          <Text style={styles.brand}>DUELL</Text>
        </View>
        <Text style={styles.course}>{course.title}</Text>
      </View>

      <Text style={styles.lang}>
        {languageName} · {native}
      </Text>

      <Text style={styles.day}>{t('languageShareCardDay', { n: Math.max(1, info.day) })}</Text>
      <Text style={styles.learned}>{t('languageShareCardLearned')}</Text>

      <View style={styles.rule} />

      <Text style={styles.meta}>
        {streak === 1
          ? t('languageShareCardStreakOne')
          : t('languageShareCardStreakMany', { n: streak })}
      </Text>
      <Text style={styles.meta}>{t('languageShareCardProgress', { n: learned })}</Text>
      <Text style={styles.foot}>
        {lang === 'de'
          ? 'Ein Wort pro Tag. 365 Wörter in einem Jahr.'
          : 'One word a day. 365 words in a year.'}
      </Text>
    </View>
  );
}

type TextNote = 'copied' | 'sent' | 'error' | null;

/**
 * Share block on the secret language page. The image button downloads or
 * shares the card above, the text button shares the spoiler-free message.
 */
export function LanguageSharePanel({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang } = useStore();
  const [note, setNote] = useState<TextNote>(null);
  const today = todayKey();
  const info = todayInfo(course, today);
  const me = course.members.find((member) => member.id === 'me');
  const streak = currentStreak(me?.learnedDays ?? [], info.day);
  const learned = learnedCount(me?.learnedDays ?? []);
  const languageName = t(course.language === 'es' ? 'languageNameEs' : 'languageNameEn');

  const onShareText = async () => {
    const outcome = await shareText(
      shareMessage({
        title: course.title,
        languageName,
        day: info.day,
        streak,
        learned,
        lang,
      }),
    );
    if (!outcome.ok) {
      if (outcome.reason === 'cancelled') setNote(null);
      else setNote('error');
      return;
    }
    setNote(outcome.method === 'clipboard' ? 'copied' : 'sent');
  };

  return (
    <View style={{ marginTop: 22 }} testID="language-share-panel">
      <SectionLabel>{t('languageShareTitle')}</SectionLabel>
      <Text style={styles.shareBody}>{t('languageShareBody')}</Text>
      <ShareableCard
        fileName={`duell-geheimsprache-tag-${Math.max(1, info.day)}`}
        testID="language-share-image"
        style={{ marginTop: 10 }}
      >
        <LanguageShareCard course={course} />
      </ShareableCard>
      <Button
        label={t('languageShareText')}
        icon="copy-outline"
        variant="secondary"
        onPress={onShareText}
        testID="language-share-text"
        style={{ marginTop: 8 }}
      />
      {note ? (
        <Text
          style={[styles.shareNote, note === 'error' && { color: colors.danger }]}
          testID="language-share-text-note"
        >
          {note === 'copied'
            ? t('languageShareCopied')
            : note === 'sent'
              ? t('languageShareSent')
              : t('languageShareError')}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.custom,
      backgroundColor: colors.surface,
      padding: 22,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    brandMark: {
      width: 24,
      height: 24,
      borderRadius: 8,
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
    course: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      flexShrink: 1,
    },
    lang: {
      color: colors.custom,
      fontSize: 12.5,
      fontWeight: '800',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      marginTop: 22,
    },
    day: {
      color: colors.text,
      fontSize: 46,
      fontWeight: '900',
      letterSpacing: -1.2,
      lineHeight: 52,
      marginTop: 4,
    },
    learned: {
      color: colors.text,
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: -0.4,
      marginTop: -4,
    },
    rule: {
      height: 1,
      backgroundColor: colors.border,
      marginTop: 18,
      marginBottom: 14,
    },
    meta: {
      color: colors.muted,
      fontSize: 14.5,
      fontWeight: '700',
      lineHeight: 21,
    },
    foot: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '500',
      marginTop: 14,
    },
    shareBody: {
      color: colors.muted,
      fontSize: 13.5,
      lineHeight: 19,
      fontWeight: '500',
      marginTop: 6,
    },
    shareNote: {
      color: colors.ok,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 8,
      textAlign: 'center',
    },
  });
