import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MediaModal } from '@/components/MediaModal';
import { MediaPicker } from '@/components/MediaPicker';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/text';
import { Card, Chip, Segmented } from '@/components/ui';
import { loc } from '@/lib/i18n';
import { isGroupChallenge, ME, participantIds, playerName } from '@/lib/players';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { checklistLogOf, doneTaskIds, mediaOf } from '@/lib/tracking';
import { Challenge, LogMedia, Side } from '@/lib/types';

/**
 * Task checklist of a challenge: each player ticks off tasks (with progress
 * x/y). Tasks can carry an optional target value. When the challenge needs a
 * proof, each player's checklist entry carries a photo or video.
 */
export function ChecklistCard({
  challenge,
  readOnly = false,
  showSideSwitch = false,
  side,
  onSideChange,
}: {
  challenge: Challenge;
  readOnly?: boolean;
  showSideSwitch?: boolean;
  side?: Side;
  onSideChange?: (side: Side) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { toggleChecklistTask, setChecklistMedia, meName, lang } = useStore();
  const t = useT();
  const ids = participantIds(challenge);
  const [ownSide, setOwnSide] = useState<Side>(ME);
  const wanted = onSideChange ? (side ?? ME) : ownSide;
  const activeSide = ids.includes(wanted) ? wanted : ME;
  const [proofError, setProofError] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const setActiveSide = (next: Side) => {
    setProofError(false);
    if (onSideChange) onSideChange(next);
    else setOwnSide(next);
  };

  const done = new Set(doneTaskIds(challenge, activeSide));
  const doneN = done.size;
  const total = challenge.tasks.length;
  const log = checklistLogOf(challenge, activeSide);
  const media = mediaOf(log);
  const proof = challenge.proof;
  const pct = total > 0 ? Math.round((doneN / total) * 100) : 0;

  const onToggle = (taskId: string) => {
    if (readOnly) return;
    const isDone = done.has(taskId);
    if (!isDone && proof === 'required' && !media) {
      setProofError(true);
      return;
    }
    setProofError(false);
    toggleChecklistTask(challenge.id, activeSide, taskId);
  };

  const onMedia = (next: LogMedia | undefined) => {
    setProofError(false);
    setChecklistMedia(challenge.id, activeSide, next);
  };

  const options = ids.map((id) => ({
    value: id,
    label: id === ME ? t('you') : playerName(challenge, id, meName),
  }));

  return (
    <Card style={styles.card} testID="checklist-card">
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Ionicons name="list-outline" size={18} color={colors.me} />
          <Text style={styles.title}>{t('checklistTitle')}</Text>
        </View>
        <View style={styles.countPill}>
          <Text style={styles.countText} testID="checklist-progress">
            {`${doneN}/${total}`}
          </Text>
        </View>
      </View>

      {showSideSwitch && options.length > 1 ? (
        <View style={{ marginTop: 12 }}>
          {options.length <= 3 ? (
            <Segmented<Side> value={activeSide} onChange={setActiveSide} options={options} />
          ) : (
            <View style={styles.chips}>
              {options.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  selected={o.value === activeSide}
                  onPress={() => setActiveSide(o.value)}
                  testID={`checklist-side-${o.value}`}
                />
              ))}
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.progressText} testID="checklist-progress-text">
        {t('checklistDone', { done: doneN, total })}
      </Text>

      <View style={{ marginTop: 6 }}>
        {challenge.tasks.map((task) => {
          const isDone = done.has(task.id);
          const title = loc(task.title, lang);
          const targetText = task.target
            ? t('taskTarget', { n: formatNumber(task.target, lang) })
            : '';
          return (
            <Pressable
              key={task.id}
              onPress={() => onToggle(task.id)}
              disabled={readOnly}
              accessibilityRole="checkbox"
              aria-checked={isDone}
              accessibilityState={{ checked: isDone, disabled: readOnly }}
              accessibilityLabel={targetText ? `${title}, ${targetText}` : title}
              testID={`check-task-${task.id}`}
              style={({ pressed }) => [
                styles.row,
                pressed && !readOnly && { opacity: 0.7 },
                readOnly && { opacity: 0.85 },
              ]}
            >
              <View style={[styles.check, isDone && styles.checkDone]}>
                {isDone ? <Ionicons name="checkmark" size={16} color={colors.meText} /> : null}
              </View>
              <Text style={[styles.taskTitle, isDone && styles.taskTitleDone]}>{title}</Text>
              {targetText ? (
                <View style={[styles.targetPill, isDone && styles.targetPillDone]}>
                  <Text style={[styles.targetText, isDone && { color: colors.muted }]}>
                    {targetText}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {total === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 14 }}>{t('noLogs')}</Text>
        ) : null}
      </View>

      {proof !== 'none' ? (
        <View style={styles.proofBox} testID="checklist-proof">
          <Text style={styles.proofLabel}>
            {proof === 'required' ? t('proofLabelRequired') : t('proofLabelOptional')}
          </Text>
          {readOnly ? (
            media ? (
              <Pressable
                onPress={() => setMediaOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={media.video ? t('playVideo') : t('viewPhoto')}
                testID={`checklist-media-${activeSide}`}
                style={({ pressed }) => [styles.proofRow, pressed && { opacity: 0.8 }]}
              >
                <MediaThumb media={media} size={64} />
                <Text style={styles.proofAttached}>{t('proofAttached')}</Text>
              </Pressable>
            ) : (
              <Text style={styles.proofHint}>–</Text>
            )
          ) : (
            <MediaPicker
              media={media}
              onChange={onMedia}
              onPreview={media ? () => setMediaOpen(true) : undefined}
              testIDPrefix="checklist-proof"
            />
          )}
          {proof === 'required' && !readOnly ? (
            <Text style={styles.proofHint} testID="checklist-proof-hint">
              {t('proofRequiredTaskHint')}
            </Text>
          ) : null}
          {proofError ? (
            <View style={styles.errorBox} testID="checklist-proof-error">
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={styles.errorText}>{t('errProofRequiredTask')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {isGroupChallenge(challenge) ? (
        <Text style={styles.groupHint}>{t('groupBadge', { n: ids.length })}</Text>
      ) : null}

      <MediaModal
        media={mediaOpen ? media : null}
        onClose={() => setMediaOpen(false)}
        onRemove={
          !readOnly && media
            ? () => {
                setMediaOpen(false);
                onMedia(undefined);
              }
            : undefined
        }
      />
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      padding: 16,
      marginTop: 16,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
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
      flexShrink: 1,
    },
    countPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
    },
    countText: {
      color: colors.me,
      fontSize: 13.5,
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
      marginTop: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.surface3,
      overflow: 'hidden',
    },
    progressFill: {
      height: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.me,
    },
    progressText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      marginTop: 7,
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
    taskTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '700',
      lineHeight: 21,
    },
    taskTitleDone: {
      color: colors.muted,
    },
    targetPill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    targetPillDone: {
      backgroundColor: 'transparent',
    },
    targetText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    proofBox: {
      marginTop: 14,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    proofLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      marginBottom: 8,
    },
    proofRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    proofAttached: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
    },
    proofHint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 10,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
    },
    groupHint: {
      color: colors.faint,
      fontSize: 11.5,
      fontWeight: '700',
      marginTop: 10,
    },
  });
