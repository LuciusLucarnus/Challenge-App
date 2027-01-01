import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Card, Chip, Segmented } from '@/components/ui';
import { todayKey } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { isGroupChallenge, ME, participantIds, playerName, rivalsOf } from '@/lib/players';
import { logsForDay, taskPointValues } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side, TaskDef } from '@/lib/types';

export function TodayCard({
  challenge,
  side = ME,
  onSideChange,
  showSideSwitch = false,
}: {
  challenge: Challenge;
  side?: Side;
  onSideChange?: (side: Side) => void;
  showSideSwitch?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { toggleTask, meName, lang } = useStore();
  const t = useT();
  const today = todayKey();
  const todayLogs = logsForDay(challenge, today);
  const values = taskPointValues(challenge);
  const ids = participantIds(challenge);
  const activeSide = ids.includes(side) ? side : ME;
  const group = isGroupChallenge(challenge);

  const sideLog = todayLogs[activeSide];
  const doneIds = sideLog?.taskIds ?? [];
  const pts = sideLog?.points ?? 0;
  const max = Math.max(1, challenge.dailyPoints);

  const otherIds = ids.filter((id) => id !== activeSide);
  const otherTexts = otherIds.map((id) => {
    const done = todayLogs[id]?.taskIds?.length ?? 0;
    return id === ME
      ? t('youToday', { done, total: challenge.tasks.length })
      : t('rivalToday', { name: playerName(challenge, id, meName), done, total: challenge.tasks.length });
  });

  const onToggle = (task: TaskDef) => {
    toggleTask(challenge.id, activeSide, task.id);
  };

  const options = ids.map((id) => ({
    value: id,
    label: id === ME ? t('you') : playerName(challenge, id, meName),
  }));

  return (
    <Card style={{ padding: 16, marginTop: 16 }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t('today')}</Text>
        </View>
        <Text style={styles.score}>
          {pts}/{challenge.dailyPoints} {t('ptsShort')}
        </Text>
      </View>

      {showSideSwitch && onSideChange ? (
        <View style={{ marginBottom: 12 }}>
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

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.min(100, (pts / max) * 100)}%` }]} />
      </View>

      <View style={{ marginTop: 10 }}>
        {challenge.tasks.map((task, i) => {
          const done = doneIds.includes(task.id);
          return (
            <Pressable
              key={task.id}
              onPress={() => onToggle(task)}
              accessibilityRole="checkbox"
              aria-checked={done}
              accessibilityState={{ checked: done }}
              accessibilityLabel={loc(task.title, lang)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.check, done && styles.checkDone]}>
                {done ? <Ionicons name="checkmark" size={16} color={colors.meText} /> : null}
              </View>
              {task.emoji ? <Text style={styles.emoji}>{task.emoji}</Text> : null}
              <Text style={[styles.taskTitle, done && styles.taskTitleDone]}>
                {loc(task.title, lang)}
              </Text>
              <Text style={[styles.points, done && { color: colors.me }]}>
                +{values[i] ?? 0}
              </Text>
            </Pressable>
          );
        })}
        {challenge.tasks.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 14 }}>{t('noLogs')}</Text>
        ) : null}
      </View>

      <View style={styles.footer}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: activeSide === ME ? colors.me : colors.rival,
            }}
          />
          <Text style={styles.footerText}>{otherTexts.join('  ·  ')}</Text>
        </View>
        <Text style={styles.footerHint}>
          {t('tasksDoneCount', { done: doneIds.length, total: challenge.tasks.length })}
        </Text>
      </View>
      {group ? (
        <Text style={styles.groupHint}>{t('groupBadge', { n: rivalsOf(challenge).length + 1 })}</Text>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  score: {
    color: colors.me,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface3,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.me,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: 10,
  },
  check: {
    width: 25,
    height: 25,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  checkDone: {
    backgroundColor: colors.me,
    borderColor: colors.me,
  },
  emoji: {
    fontSize: 16,
  },
  taskTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '700',
  },
  taskTitleDone: {
    color: colors.muted,
  },
  points: {
    color: colors.faint,
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
    flexWrap: 'wrap',
  },
  footerText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  footerHint: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '600',
  },
  groupHint: {
    color: colors.faint,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 8,
  },
});
