import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { Card, Chip, Toggle, useInputStyle } from '@/components/ui';
import { loc } from '@/lib/i18n';
import {
  DEFAULT_REMINDER_TIME,
  isValidReminderTime,
  REMINDER_TIME_PRESETS,
  reminderTimeOf,
} from '@/lib/reminderTime';
import {
  getReminderPermission,
  remindersSupported,
  requestReminderPermission,
} from '@/lib/reminders';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

/**
 * Daily reminder of one challenge: on/off switch and time. Native plans one
 * local notification per day; the browser only stores the setting and says
 * that reminders run on the phone. No nagging beyond that single reminder.
 */
export function ReminderCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const t = useT();
  const { lang, setReminderTime, setReminderEnabled } = useStore();
  const [draft, setDraft] = useState(() => challenge.reminderTime ?? DEFAULT_REMINDER_TIME);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'denied' | 'unavailable' | null>(null);

  const enabled = challenge.reminderEnabled === true;
  const activeTime = reminderTimeOf(challenge);
  const title = loc(challenge.title, lang);

  const applyTime = (value: string) => {
    setDraft(value);
    if (isValidReminderTime(value)) {
      setErr(false);
      setReminderTime(challenge.id, value);
    } else {
      setErr(true);
    }
  };

  const onToggle = async (next: boolean) => {
    if (busy) return;
    setNotice(null);
    if (!remindersSupported) {
      // Web: keep the choice, the hint explains that only the phone reminds.
      setReminderEnabled(challenge.id, next);
      return;
    }
    if (!next) {
      setReminderEnabled(challenge.id, false);
      return;
    }
    setBusy(true);
    try {
      let permission = await getReminderPermission();
      if (permission === 'denied') permission = await requestReminderPermission();
      if (permission === 'granted') {
        setReminderEnabled(challenge.id, true);
      } else {
        setReminderEnabled(challenge.id, false);
        setNotice(permission === 'denied' ? 'denied' : 'unavailable');
      }
    } finally {
      setBusy(false);
    }
  };

  const hint = !remindersSupported
    ? t('remindersWeb')
    : notice === 'denied'
      ? t('remindersDenied')
      : notice === 'unavailable'
        ? t('remindersUnavailable')
        : enabled
          ? t('reminderHintOn', { time: activeTime })
          : t('reminderHintOff');

  return (
    <Card style={styles.card} testID="reminder-card">
      <View style={styles.head}>
        <Ionicons name="notifications-outline" size={17} color={colors.me} />
        <Text style={styles.title}>{t('reminderSection')}</Text>
      </View>

      <View style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>{t('reminderToggle')}</Text>
        <Toggle
          value={enabled}
          onValueChange={(next) => {
            void onToggle(next);
          }}
          disabled={busy}
          accessibilityLabel={t('reminderToggleA11y', { title })}
          testID="reminder-toggle"
        />
      </View>

      <Text style={styles.label}>{t('reminderTimeLabel')}</Text>
      <View style={styles.timeRow}>
        <TextInput
          value={draft}
          onChangeText={applyTime}
          placeholder={DEFAULT_REMINDER_TIME}
          placeholderTextColor={colors.faint}
          selectionColor={colors.me}
          maxLength={5}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t('reminderTimeLabel')}
          testID="reminder-time-input"
          style={[inputStyle, styles.input, err && { borderColor: colors.danger }]}
        />
        {REMINDER_TIME_PRESETS.map((preset) => (
          <Chip
            key={preset}
            label={preset}
            selected={activeTime === preset && !err}
            onPress={() => applyTime(preset)}
            testID={`reminder-preset-${preset}`}
          />
        ))}
      </View>
      <Text
        testID="reminder-hint"
        style={[
          styles.hint,
          notice && { color: colors.danger },
          err && { color: colors.danger },
          !remindersSupported && !err && { color: colors.muted },
        ]}
      >
        {err ? t('reminderTimeInvalid') : hint}
      </Text>
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 16,
      padding: 15,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    title: {
      flex: 1,
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '900',
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 4,
    },
    toggleLabel: {
      flex: 1,
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '700',
    },
    label: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      marginTop: 8,
      marginBottom: 7,
    },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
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
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 9,
    },
  });
