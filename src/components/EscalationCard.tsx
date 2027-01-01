import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Button, Card, Chip, Segmented } from '@/components/ui';
import { formatDay, todayKey } from '@/lib/date';
import {
  escalationBestStreak,
  escalationDoneDays,
  escalationGoal,
  escalationOutcome,
  escalationStreak,
  escalationToday,
} from '@/lib/escalation';
import { ME, participantIds, playerName } from '@/lib/players';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

/**
 * Today's goal of an escalation challenge: the growing target, what is
 * already logged, the streak, and what happens when a day was missed.
 * Amounts are logged through the normal entry sheet and add up per day.
 */
export function EscalationCard({
  challenge,
  side = ME,
  onSideChange,
  showSideSwitch = false,
  onAdd,
}: {
  challenge: Challenge;
  side?: Side;
  onSideChange?: (side: Side) => void;
  showSideSwitch?: boolean;
  onAdd?: (side: Side) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { finishChallenge, meName, lang } = useStore();
  const t = useT();
  const [lostOpen, setLostOpen] = useState(false);
  const today = todayKey();
  const config = challenge.escalation;
  if (!config) return null;

  const ids = participantIds(challenge);
  const activeSide = ids.includes(side) ? side : ME;
  const solo = ids.length === 1;
  const outcome = escalationOutcome(challenge, today);
  const miss = outcome.misses.find((m) => m.side === activeSide) ?? null;
  const st = escalationToday(challenge, activeSide, today);
  const streak = escalationStreak(challenge, activeSide, today);
  const best = escalationBestStreak(challenge, activeSide, today);
  const doneDays = escalationDoneDays(challenge, activeSide, today);
  const unit = challenge.unit.trim();
  const fmt = (n: number) => formatNumber(n, lang);
  const withUnit = (n: number) => (unit ? `${fmt(n)} ${unit}` : fmt(n));
  const streakText = (n: number) => (n === 1 ? t('streakDayOne') : t('streakDays', { n }));
  const accent = activeSide === ME ? colors.me : colors.rival;
  const pct = st.goal > 0 ? Math.min(100, (st.amount / st.goal) * 100) : 0;
  const options = ids.map((id) => ({
    value: id,
    label: id === ME ? t('you') : playerName(challenge, id, meName),
  }));

  return (
    <>
      <Card style={styles.card} testID="escalation-card">
        {showSideSwitch && onSideChange && ids.length > 1 ? (
          <View style={{ marginBottom: 14 }}>
            {options.length <= 3 ? (
              <Segmented<Side> value={activeSide} onChange={onSideChange} options={options} />
            ) : (
              <View style={styles.chips}>
                {options.map((o) => (
                  <Chip
                    key={o.value}
                    label={o.label}
                    selected={o.value === activeSide}
                    onPress={() => onSideChange(o.value)}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}

        <View style={styles.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>{t('today')}</Text>
            <Text style={styles.sub} testID="esc-day">
              {st.before
                ? t('escBeforeTitle')
                : t('escDayOf', { day: st.day, total: st.days })}
            </Text>
          </View>
          <View
            style={[styles.dayPill, { backgroundColor: colors.surface2, borderColor: colors.border }]}
          >
            <Ionicons name="trending-up" size={13} color={accent} />
            <Text style={[styles.dayPillText, { color: accent }]} testID="esc-goal">
              {withUnit(st.goal)}
            </Text>
          </View>
        </View>

        {st.before ? (
          <View style={styles.noteBox} testID="esc-before">
            <Ionicons name="calendar-outline" size={16} color={colors.muted} />
            <Text style={styles.noteText}>
              {t('escBeforeBody', {
                date: formatDay(challenge.startDate, lang),
                goal: withUnit(st.goal),
              })}
            </Text>
          </View>
        ) : miss ? (
          <View style={[styles.outBox, { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }]} testID="esc-out">
            <View style={styles.outHead}>
              <Ionicons name="close-circle" size={19} color={colors.danger} />
              <Text style={styles.outTitle}>
                {solo ? t('escStreakEndedTitle') : t('escOutTitle')}
              </Text>
            </View>
            <Text style={styles.outLine} testID="esc-out-line">
              {t('escOutLine', {
                day: miss.dayNumber,
                date: formatDay(miss.day, lang),
              })}
            </Text>
            <Text style={styles.outStats}>
              {t('escBestStreak', { streak: streakText(best) })}
              {' · '}
              {t('escDoneStats', { done: doneDays, total: st.days })}
            </Text>
            {solo ? (
              <Button
                label={t('escMarkLost')}
                icon="flag-outline"
                variant="danger"
                onPress={() => setLostOpen(true)}
                testID="esc-mark-lost"
                style={{ marginTop: 12 }}
              />
            ) : null}
          </View>
        ) : st.after ? (
          <View style={styles.noteBox} testID="esc-after">
            <Ionicons name="flag-outline" size={16} color={colors.muted} />
            <Text style={styles.noteText}>
              {t('escBestStreak', { streak: streakText(best) })}
              {' · '}
              {t('escDoneStats', { done: doneDays, total: st.days })}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.goalRow}>
              <Text style={styles.goalLabel}>{t('escGoalLabel')}</Text>
              <Text style={styles.goalValue} testID="esc-goal-today">
                {withUnit(st.goal)}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${pct}%`, backgroundColor: accent },
                ]}
              />
            </View>
            <View style={styles.progressRow}>
              <Text style={styles.progressText} testID="esc-progress">
                {t('escProgress', { amount: fmt(st.amount), goal: withUnit(st.goal) })}
              </Text>
              {st.done ? (
                <View style={styles.doneRow} testID="esc-done">
                  <Ionicons name="checkmark-circle" size={15} color={colors.me} />
                  <Text style={[styles.doneText, { color: colors.me }]}>{t('escDoneToday')}</Text>
                </View>
              ) : (
                <Text style={styles.leftText} testID="esc-left">
                  {t('escLeft', { left: withUnit(st.goal - st.amount) })}
                </Text>
              )}
            </View>

            <View style={styles.statRow}>
              <View
                style={[
                  styles.statPill,
                  { backgroundColor: colors.meSoft, borderColor: colors.meBorder },
                ]}
                testID="esc-streak"
              >
                <Ionicons name="flame" size={12} color={colors.me} />
                <Text style={[styles.statText, { color: colors.me }]}>
                  {t('streak')} · {streakText(streak)}
                </Text>
              </View>
              <View style={styles.statPill}>
                <Ionicons name="checkmark-done" size={12} color={colors.muted} />
                <Text style={styles.statText}>
                  {t('escDoneStats', { done: doneDays, total: st.days })}
                </Text>
              </View>
            </View>

            {st.day < st.days ? (
              <Text style={styles.nextText} testID="esc-next">
                {t('escNext', { goal: withUnit(escalationGoal(config, st.day + 1)) })}
              </Text>
            ) : null}
            <Text style={styles.hint}>{t('escSpreadHint')}</Text>

            {onAdd ? (
              <Button
                label={st.done ? t('escAddMoreCta') : t('escAddCta')}
                icon="add"
                variant={st.done ? 'secondary' : 'primary'}
                onPress={() => onAdd(activeSide)}
                testID="esc-add"
                style={{ marginTop: 14 }}
              />
            ) : null}
          </>
        )}
      </Card>

      <ConfirmSheet
        visible={lostOpen}
        title={t('escMarkLostTitle')}
        body={t('escMarkLostBody')}
        confirmLabel={t('escMarkLost')}
        destructive
        onClose={() => setLostOpen(false)}
        onConfirm={() => {
          finishChallenge(challenge.id);
          setLostOpen(false);
        }}
      />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 16,
      padding: 16,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    title: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
    },
    sub: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '700',
      marginTop: 1,
      fontVariant: ['tabular-nums'],
    },
    dayPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    dayPillText: {
      fontSize: 13.5,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
    noteBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
    },
    noteText: {
      flex: 1,
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '600',
      lineHeight: 19,
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 14,
      marginBottom: 8,
      flexWrap: 'wrap',
    },
    goalLabel: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '800',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    goalValue: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '900',
      letterSpacing: -0.3,
      fontVariant: ['tabular-nums'],
    },
    progressTrack: {
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface3,
      overflow: 'hidden',
    },
    progressFill: {
      height: 8,
      borderRadius: radius.pill,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 8,
    },
    progressText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    leftText: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    doneRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    doneText: {
      fontSize: 13.5,
      fontWeight: '800',
    },
    statRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 12,
    },
    statPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    nextText: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '700',
      marginTop: 10,
      fontVariant: ['tabular-nums'],
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    outBox: {
      marginTop: 14,
      padding: 13,
      borderRadius: radius.md,
      borderWidth: 1,
    },
    outHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    outTitle: {
      color: colors.danger,
      fontSize: 16,
      fontWeight: '900',
    },
    outLine: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 6,
    },
    outStats: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 4,
    },
  });
