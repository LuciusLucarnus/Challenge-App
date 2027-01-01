import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Onboarding } from '@/components/Onboarding';
import { FontScaleProvider } from '@/lib/fontScale';
import { escalationToday } from '@/lib/escalation';
import { loc } from '@/lib/i18n';
import { dueReminderChallenges } from '@/lib/reminderTime';
import { formatNumber } from '@/lib/scoring';
import {
  remindersSupported,
  ReminderItem,
  ReminderSyncPayload,
  reminderTimeOf,
  subscribeReminderResponses,
  syncReminders,
} from '@/lib/reminders';
import { AppProvider, useStore, useT } from '@/lib/store';
import {
  WEEKLY_REMINDER_WEEKDAY,
  WEEKLY_REVIEW_ROUTE,
  weeklyReminderTimeOf,
} from '@/lib/weeklyReminder';
import { weeklyNotificationText } from '@/lib/weeklyReport';
import {
  ThemeColors,
  ThemeProvider,
  useColors,
  useTheme,
  useThemedStyles,
} from '@/lib/theme';

/**
 * Keeps local notifications in sync with the active challenges that have
 * their daily reminder switched on, plus the optional Sunday weekly review
 * with the numbers of the week. Tapping the weekly notification opens the
 * weekly review. On web this is a no-op; nothing is sent to a server.
 */
function ReminderSync() {
  const { challenges, lang, weeklyReminderEnabled, weeklyReminderTime } = useStore();
  const t = useT();
  const router = useRouter();
  const payload = useMemo<ReminderSyncPayload>(() => {
    if (!remindersSupported) return { daily: [], weekly: null };
    const title = t('reminderTitle');
    const daily: ReminderItem[] = dueReminderChallenges(challenges).map((c) => {
      const esc = c.escalation ? escalationToday(c, 'me') : null;
      const cTitle = loc(c.title, lang);
      const body = c.dailyClip
        ? t('reminderClipBody', { title: cTitle })
        : esc && !esc.before && !esc.after
          ? t('reminderEscBody', {
              title: cTitle,
              day: esc.day,
              goal: formatNumber(esc.goal, lang),
              unit: c.unit,
            })
          : t('reminderBody', { title: cTitle });
      return { id: c.id, title, body, time: reminderTimeOf(c) };
    });
    const weekly = weeklyReminderEnabled
      ? {
          ...weeklyNotificationText(challenges, lang, t),
          time: weeklyReminderTimeOf({ weeklyReminderTime }),
          weekday: WEEKLY_REMINDER_WEEKDAY,
          url: WEEKLY_REVIEW_ROUTE,
        }
      : null;
    return { daily, weekly };
  }, [challenges, lang, t, weeklyReminderEnabled, weeklyReminderTime]);
  useEffect(() => {
    if (!remindersSupported) return;
    void syncReminders(payload);
  }, [payload]);
  useEffect(() => {
    if (!remindersSupported) return;
    return subscribeReminderResponses((url) => {
      if (url === WEEKLY_REVIEW_ROUTE) router.push('/weekly');
    });
  }, [router]);

  return null;
}

function RootNavigator() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { scheme } = useTheme();
  const { ready, onboardingDone } = useStore();

  // Web: keep the browser's own UI (scrollbars, overscroll) in the active
  // color scheme too.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.colorScheme = scheme;
    document.body.style.backgroundColor = colors.bgOuter;
  }, [scheme, colors]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.me} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.outer}>
      <View style={styles.column}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="new" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="import" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="language/index" />
          <Stack.Screen name="language/new" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="join" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="archive" />
          <Stack.Screen name="weekly" />
          <Stack.Screen name="challenge/[id]" />
          <Stack.Screen name="film/[id]" />
          <Stack.Screen name="year" />
          <Stack.Screen name="compare" />
          <Stack.Screen name="share/[id]" options={{ animation: 'fade_from_bottom' }} />
        </Stack>
        {onboardingDone ? null : <Onboarding />}
      </View>
      <ReminderSync />
    </View>
  );
}

function RootThemed() {
  const { scheme } = useTheme();
  // Dark backgrounds need light status bar text and vice versa.
  return (
    <>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <RootNavigator />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <FontScaleProvider>
          <ThemeProvider>
            <RootThemed />
          </ThemeProvider>
        </FontScaleProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    loading: {
      flex: 1,
      backgroundColor: colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outer: {
      flex: 1,
      backgroundColor: colors.bgOuter,
      alignItems: 'center',
    },
    column: {
      flex: 1,
      width: '100%',
      maxWidth: 600,
      backgroundColor: colors.bg,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
  });
