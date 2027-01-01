import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { Card, Chip, Toggle, useInputStyle } from '@/components/ui';
import { isValidReminderTime } from '@/lib/reminderTime';
import {
  getReminderPermission,
  remindersSupported,
  requestReminderPermission,
} from '@/lib/reminders';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  DEFAULT_WEEKLY_REMINDER_TIME,
  formatWeeklyReminderAt,
  nextWeeklyReminderAt,
  WEEKLY_REMINDER_PRESETS,
  weeklyReminderTimeOf,
} from '@/lib/weeklyReminder';
import { weeklyNotificationText } from '@/lib/weeklyReport';

/**
 * Settings card for the Sunday weekly review reminder. Off by default. The
 * next Sunday and a preview of the notification text are calculated live,
 * also on web, so the schedule can be checked without a device.
 */
export function WeeklyReminderCard() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const t = useT();
  const {
    challenges,
    lang,
    weeklyReminderEnabled,
    weeklyReminderTime,
    setWeeklyReminderEnabled,
    setWeeklyReminderTime,
  } = useStore();
  const enabled = weeklyReminderEnabled;
  const activeTime = weeklyReminderTimeOf({ weeklyReminderTime });
  // Only invalid drafts are kept locally; valid times come straight from the store.
  const [draftOverride, setDraftOverride] = useState<string | null>(null);
  const draft = draftOverride ?? activeTime;
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'denied' | 'unavailable' | null>(null);

  const applyTime = (value: string) => {
    if (isValidReminderTime(value)) {
      setDraftOverride(null);
      setErr(false);
      setWeeklyReminderTime(value);
    } else {
      setDraftOverride(value);
      setErr(true);
    }
  };

  const onToggle = async (next: boolean) => {
    if (busy) return;
    setNotice(null);
    if (!remindersSupported) {
      setWeeklyReminderEnabled(next);
      return;
    }
    if (!next) {
      setWeeklyReminderEnabled(false);
      return;
    }
    setBusy(true);
    try {
      let permission = await getReminderPermission();
      if (permission === 'denied') permission = await requestReminderPermission();
      if (permission === 'granted') {
        setWeeklyReminderEnabled(true);
      } else {
        setWeeklyReminderEnabled(false);
        setNotice(permission === 'denied' ? 'denied' : 'unavailable');
      }
    } finally {
      setBusy(false);
    }
  };

  const nextText = useMemo(
    () =>
      t('weeklyNext', {
        when: formatWeeklyReminderAt(nextWeeklyReminderAt(new Date(), activeTime), lang),
      }),
    [activeTime, lang, t],
  );
  const preview = useMemo(
    () => weeklyNotificationText(challenges, lang, t),
    [challenges, lang, t],
  );

  const hint =
    notice === 'denied'
      ? t('remindersDenied')
      : notice === 'unavailable'
        ? t('remindersUnavailable')
        : enabled
          ? t('weeklyReminderHintOn', { time: activeTime })
          : t('weeklyReminderHintOff');

  return (
    <Card style={styles.card} testID="weekly-reminder-card">
      <View style={styles.headRow}>
        <View style={styles.iconBox}>
          <Ionicons name="calendar-outline" size={19} color={colors.coral} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{t('weeklyReminderTitle')}</Text>
          <Text style={styles.sub}>{t('weeklyReminderSub')}</Text>
        </View>
        <Toggle
          value={enabled}
          onValueChange={(next) => {
            void onToggle(next);
          }}
          disabled={busy}
          accessibilityLabel={t('weeklyReminderTitle')}
          testID="weekly-toggle"
        />
      </View>

      <Text
        testID="weekly-hint"
        style={[
          styles.hint,
          notice && { color: colors.danger },
          !remindersSupported && !enabled && { color: colors.muted },
        ]}
      >
        {hint}
      </Text>

      {enabled ? (
        <>
          <Text style={styles.label}>{t('reminderTimeLabel')}</Text>
          <View style={styles.timeRow}>
            <TextInput
              value={draft}
              onChangeText={applyTime}
              placeholder={DEFAULT_WEEKLY_REMINDER_TIME}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              maxLength={5}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={t('weeklyReminderTimeA11y')}
              testID="weekly-time-input"
              style={[inputStyle, styles.input, err && { borderColor: colors.danger }]}
            />
          </View>
          <View style={styles.presetRow}>
            {WEEKLY_REMINDER_PRESETS.map((preset) => (
              <Chip
                key={preset}
                label={preset}
                selected={activeTime === preset && !err}
                onPress={() => applyTime(preset)}
                testID={`weekly-preset-${preset}`}
              />
            ))}
          </View>
          {err ? (
            <Text style={[styles.hint, { color: colors.danger }]} testID="weekly-time-invalid">
              {t('reminderTimeInvalid')}
            </Text>
          ) : (
            <>
              <View style={styles.nextBox}>
                <Ionicons name="time-outline" size={15} color={colors.coral} />
                <Text style={styles.nextText} testID="weekly-next">
                  {nextText}
                </Text>
              </View>
              {!remindersSupported ? (
                <Text style={styles.hint} testID="weekly-web">
                  {t('weeklyReminderWeb')}
                </Text>
              ) : null}
              <View style={styles.previewBox} testID="weekly-preview">
                <Text style={styles.previewLabel}>{t('weeklyPreviewLabel')}</Text>
                <Text style={styles.previewTitle}>{preview.title}</Text>
                <Text style={styles.previewBody}>{preview.body}</Text>
              </View>
            </>
          )}
        </>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 10,
      padding: 15,
    },
    headRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: colors.coralSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '800',
    },
    sub: {
      color: colors.muted,
      fontSize: 12.5,
      lineHeight: 17,
      fontWeight: '500',
      marginTop: 2,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 10,
    },
    label: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      marginTop: 12,
      marginBottom: 7,
    },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    presetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      marginTop: 8,
    },
    input: {
      width: 96,
      minHeight: 48,
      paddingVertical: 8,
      textAlign: 'center',
      fontSize: 17,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
    nextBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 12,
      padding: 11,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    nextText: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
    },
    previewBox: {
      marginTop: 10,
      padding: 11,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewLabel: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.4,
      textTransform: 'uppercase',
      marginBottom: 5,
    },
    previewTitle: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '800',
    },
    previewBody: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 2,
    },
  });
