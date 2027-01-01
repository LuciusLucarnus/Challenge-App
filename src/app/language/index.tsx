import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { LanguageCalendar } from '@/components/LanguageCalendar';
import { LanguageGroupCard } from '@/components/LanguageGroupCard';
import { LanguageReview } from '@/components/LanguageReview';
import { LanguageSharePanel } from '@/components/LanguageShareCard';
import { LanguageTodayCard } from '@/components/LanguageTodayCard';
import { Button, Card, EmptyState, IconButton, SectionLabel } from '@/components/ui';
import { todayKey } from '@/lib/date';
import {
  COURSE_DAYS,
  MILESTONES,
  isGrowing,
  languageMeta,
  learnedCount,
  nextMilestone,
  todayInfo,
  wordCount,
} from '@/lib/language';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

function ProgressCard({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const me = course.members.find((member) => member.id === 'me');
  const learned = learnedCount(me?.learnedDays ?? []);
  const percent = Math.min(100, (learned / COURSE_DAYS) * 100);
  const next = nextMilestone(learned);

  return (
    <Card style={{ marginTop: 14 }} testID="language-progress-card">
      <Text style={styles.cardTitle}>{t('languageProgressTitle')}</Text>
      <Text style={styles.progressCount} testID="language-progress-count">
        {t('languageProgressOf', { n: learned })}
      </Text>
      <View
        style={styles.barTrack}
        testID="language-progress-bar"
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: COURSE_DAYS, now: learned }}
      >
        <View style={[styles.barFill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.milestones} testID="language-milestones">
        {MILESTONES.map((milestone) => {
          const done = learned >= milestone;
          return (
            <View
              key={milestone}
              style={[styles.milestone, done && styles.milestoneDone]}
              testID={`language-milestone-${milestone}`}
              accessible
              accessibilityLabel={`${milestone}: ${
                done ? t('languageMilestoneDone') : t('languageMilestoneOpen')
              }`}
            >
              <Ionicons
                name={done ? 'checkmark-circle' : 'ellipse-outline'}
                size={16}
                color={done ? colors.ok : colors.faint}
              />
              <Text style={[styles.milestoneNum, done && { color: colors.text }]}>
                {milestone}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.hint} testID="language-next-milestone">
        {next === null
          ? t('languageAllMilestones')
          : t('languageNextMilestone', { n: next })}
      </Text>
    </Card>
  );
}

export default function LanguageScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language } = useStore();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
      <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
      <Text style={styles.topTitle}>{t('languageLabel')}</Text>
      <View style={{ width: 40 }} />
    </View>
  );

  if (!language) {
    return (
      <View style={styles.root}>
        {topBar}
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <Card style={{ marginTop: 8 }} testID="language-empty">
            <EmptyState
              icon="chatbubbles-outline"
              title={t('languageSettingsNone')}
              text={t('languageHomeSub')}
            >
              <Button
                label={t('languageSettingsStart')}
                icon="add"
                onPress={() => router.push('/language/new')}
                testID="language-empty-start"
              />
            </EmptyState>
          </Card>
        </ScrollView>
      </View>
    );
  }

  const today = todayKey();
  const info = todayInfo(language, today);
  const meta = languageMeta(language.language);
  const languageName = t(language.language === 'es' ? 'languageNameEs' : 'languageNameEn');
  const shownDay = Math.min(COURSE_DAYS, Math.max(1, info.day));
  const growing = isGrowing(language.language);

  return (
    <View style={styles.root}>
      {topBar}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="language-screen"
      >
        <Text style={styles.h1}>{language.title}</Text>
        <View style={styles.heroRow}>
          <View style={styles.langBadge}>
            <Text style={styles.langBadgeText}>{meta.badge}</Text>
          </View>
          <Text style={styles.heroSub}>
            {languageName} · {t('languageDayOf', { n: shownDay })}
          </Text>
        </View>
        {growing ? (
          <Text style={styles.heroNote} testID="language-growing-note">
            {t('languageGrowing', { n: wordCount(language.language) })}
          </Text>
        ) : null}

        <View style={{ marginTop: 14 }}>
          <LanguageTodayCard course={language} showGrowing={false} />
        </View>

        <ProgressCard course={language} />
        <LanguageCalendar course={language} />
        <LanguageReview course={language} />
        {info.word && info.learned ? (
          <LanguageSharePanel course={language} />
        ) : (
          <Text style={styles.shareHint} testID="language-share-hint">
            {t('languageShareBody')}
          </Text>
        )}
        <LanguageGroupCard course={language} />

        <View style={{ marginTop: 22 }}>
          <SectionLabel>{t('languageSettingsSection')}</SectionLabel>
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel={t('languageOpenSettings')}
            testID="language-open-settings"
            style={({ pressed }) => [styles.settingsLink, pressed && { opacity: 0.65 }]}
          >
            <Ionicons name="settings-outline" size={16} color={colors.muted} />
            <Text style={styles.settingsLinkText}>{t('languageOpenSettings')}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.faint} />
          </Pressable>
        </View>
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
      paddingHorizontal: 14,
      paddingBottom: 6,
    },
    topTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
      textAlign: 'center',
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 40,
    },
    h1: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.6,
      lineHeight: 36,
    },
    heroRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 8,
    },
    langBadge: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    langBadgeText: {
      color: colors.custom,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    heroSub: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '700',
      flexShrink: 1,
    },
    heroNote: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 6,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    progressCount: {
      color: colors.text,
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: -0.5,
      marginTop: 8,
    },
    barTrack: {
      height: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      marginTop: 10,
    },
    barFill: {
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: colors.ok,
    },
    milestones: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 14,
    },
    milestone: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface2,
    },
    milestoneDone: {
      borderColor: colors.okBorder,
      backgroundColor: colors.okSoft,
    },
    milestoneNum: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '800',
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '600',
      marginTop: 12,
    },
    shareHint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 14,
    },
    settingsLink: {
      minHeight: 48,
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    settingsLinkText: {
      flex: 1,
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '700',
    },
  });
