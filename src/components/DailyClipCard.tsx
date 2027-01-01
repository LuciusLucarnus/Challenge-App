import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { ClipCaptureSheet, clipReasonKey } from '@/components/ClipCaptureSheet';
import { MediaModal } from '@/components/MediaModal';
import { Button, Card, Chip, Segmented } from '@/components/ui';
import {
  clipCatchupDays,
  clipDayNumber,
  clipDayState,
  clipFilmedCount,
  clipForDay,
  clipGapDays,
  clipPlanDays,
  clipSize,
} from '@/lib/clips';
import { formatDay, todayKey } from '@/lib/date';
import { loc, TKey } from '@/lib/i18n';
import {
  ClipDraft,
  discardClipDraft,
  persistClipDraft,
  pickClipFromLibrary,
  PickClipResult,
  shareClipVideo,
} from '@/lib/media';
import { ME, participantIds, playerName } from '@/lib/players';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

/**
 * Daily 10-second clip card: day counter, today's state, record and gallery
 * buttons, progress of the year and a link to today's clip. Every calendar
 * day has one clip; a new clip replaces only the same day. Missed past days
 * can be caught up from the gap list.
 */
export function DailyClipCard({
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
  const { saveDailyClip, startDailyClipToday, meName, lang } = useStore();
  const t = useT();
  const today = todayKey();

  const ids = participantIds(challenge);
  const activeSide = ids.includes(side) ? side : ME;
  const total = clipPlanDays(challenge);
  const state = clipDayState(challenge, activeSide, today);
  const filmed = clipFilmedCount(challenge, activeSide);
  const gapDays = clipGapDays(challenge, activeSide, today);
  const todayLog = state.phase === 'open' ? state.todayLog : undefined;
  const day = state.phase === 'open' ? state.day : 1;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [targetDay, setTargetDay] = useState<string>(today);
  const [initialDraft, setInitialDraft] = useState<ClipDraft | null>(null);
  const [errorKey, setErrorKey] = useState<TKey | null>(null);
  const [note, setNote] = useState<{ kind: 'saved' | 'replaced'; day: number } | null>(null);
  const [watchOpen, setWatchOpen] = useState(false);
  const [catchupOpen, setCatchupOpen] = useState(false);

  const options = ids.map((id) => ({
    value: id,
    label: id === ME ? t('you') : playerName(challenge, id, meName),
  }));

  const openSheet = (target: string = today) => {
    setErrorKey(null);
    setNote(null);
    setInitialDraft(null);
    setTargetDay(target);
    setSheetOpen(true);
  };

  const chooseVideo = async () => {
    setErrorKey(null);
    setNote(null);
    const res = await pickClipFromLibrary();
    if (!res.ok) {
      if (res.reason !== 'cancelled') setErrorKey(clipReasonKey(res.reason));
      return;
    }
    setTargetDay(today);
    setInitialDraft(res.draft);
    setSheetOpen(true);
  };

  const pickLibrary = async (): Promise<PickClipResult> => pickClipFromLibrary();

  const confirmDraft = async (draft: ClipDraft): Promise<boolean> => {
    const target = targetDay;
    const ref = await persistClipDraft(draft);
    if (!ref) return false;
    const hadClip = !!clipForDay(challenge, activeSide, target);
    saveDailyClip(challenge.id, activeSide, ref, clipSize(draft.width, draft.height), target);
    discardClipDraft(draft);
    const targetNumber = Math.max(1, Math.min(total, clipDayNumber(challenge, target)));
    setNote({ kind: hadClip ? 'replaced' : 'saved', day: targetNumber });
    return true;
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setInitialDraft(null);
  };

  const caption = t('clipCaption', { day, total, date: formatDay(today, lang) });
  const subline = loc(challenge.title, lang);
  const pct = total > 0 ? Math.min(100, (filmed / total) * 100) : 0;
  const catchupDays = clipCatchupDays(gapDays);

  return (
    <Card style={styles.card} testID="daily-clip-card">
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker}>{t('clipCardTitle')}</Text>
          {state.phase === 'open' ? (
            <Text style={styles.day} testID="clip-day-counter">
              {t('clipDayProgress', { day: state.day, total })}
            </Text>
          ) : null}
        </View>
        <View style={styles.iconBox}>
          <Ionicons name="videocam-outline" size={19} color={colors.me} />
        </View>
      </View>

      {showSideSwitch && onSideChange ? (
        <View style={{ marginTop: 12 }}>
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

      {state.phase === 'before' ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.stateTitle} testID="clip-before-title">
            {t('clipBeforeTitle', { date: formatDay(state.startsOn, lang) })}
          </Text>
          <Text style={styles.body}>
            {state.daysUntil === 1
              ? t('clipBeforeTextOne')
              : t('clipBeforeText', { n: state.daysUntil })}
          </Text>
          <View style={{ marginTop: 12, gap: 8 }}>
            <Button
              label={t('clipBeforeStartCta')}
              icon="today-outline"
              onPress={() => startDailyClipToday(challenge.id)}
              testID="clip-start-today"
            />
            <Text style={styles.hint}>{t('clipBeforeStartHint', { total })}</Text>
          </View>
        </View>
      ) : state.phase === 'complete' ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.stateTitle}>{t('clipCompleteTitle')}</Text>
          <Text style={styles.body}>{t('clipCompleteText')}</Text>
        </View>
      ) : todayLog ? (
        <View style={{ marginTop: 10 }}>
          <View style={styles.doneRow}>
            <Ionicons name="checkmark-circle" size={20} color={colors.ok} />
            <Text style={styles.stateTitle} testID="clip-today-done">
              {t('clipTodayDone')}
            </Text>
          </View>
          <Text style={styles.body} testID="clip-today-done-text">
            {t('clipTodayDoneText', { day: state.day })}
          </Text>
          <View style={{ marginTop: 12, gap: 8 }}>
            <Button
              label={t('clipReplaceCta')}
              icon="videocam-outline"
              variant="secondary"
              onPress={() => openSheet(today)}
              testID="clip-replace"
            />
            <Button
              label={t('clipWatchToday')}
              icon="play-circle-outline"
              variant="ghost"
              onPress={() => setWatchOpen(true)}
              testID="clip-watch-today"
            />
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.body}>{t('clipTodayTitle')}</Text>
          <View style={{ marginTop: 12, gap: 8 }}>
            <Button
              label={t('clipRecordCta')}
              icon="videocam"
              onPress={() => openSheet(today)}
              testID="clip-record-cta"
            />
            <Button
              label={t('clipChooseCta')}
              icon="images-outline"
              variant="secondary"
              onPress={() => void chooseVideo()}
              testID="clip-choose-cta"
            />
          </View>
        </View>
      )}

      {errorKey ? (
        <View style={styles.errorBox} testID="clip-error">
          <Ionicons name="alert-circle" size={17} color={colors.danger} />
          <Text style={styles.errorText}>{t(errorKey)}</Text>
        </View>
      ) : null}
      {note ? (
        <Text style={styles.note} testID="clip-note">
          {note.kind === 'replaced'
            ? t('clipReplacedNote', { day: note.day })
            : t('clipSavedNote', { day: note.day, total })}
        </Text>
      ) : null}

      <View style={styles.progressBlock}>
        <Text style={styles.progressText} testID="clip-filmed">
          {t('clipFilmed', { n: filmed, total })}
        </Text>
        <View style={styles.track} testID="clip-filmed-track">
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        {gapDays.length > 0 ? (
          <>
            <Text style={styles.gapText} testID="clip-gap">
              {gapDays.length === 1 ? t('filmGapOne') : t('filmGapMany', { n: gapDays.length })}
            </Text>
            <Pressable
              onPress={() => setCatchupOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: catchupOpen }}
              testID="clip-catchup-toggle"
              style={({ pressed }) => [styles.catchupToggle, pressed && { opacity: 0.6 }]}
            >
              <Ionicons
                name={catchupOpen ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={colors.me}
              />
              <Text style={styles.catchupToggleText}>
                {catchupOpen ? t('clipPastHide') : t('clipPastToggle')}
              </Text>
            </Pressable>
            {catchupOpen ? (
              <View style={styles.catchupBox} testID="clip-catchup">
                <Text style={styles.hint}>{t('clipPastHint')}</Text>
                <View style={styles.chips}>
                  {catchupDays.map((gap) => (
                    <Chip
                      key={gap}
                      label={t('clipPastDay', {
                        day: clipDayNumber(challenge, gap),
                        date: formatDay(gap, lang),
                      })}
                      onPress={() => openSheet(gap)}
                      testID={`clip-gap-day-${gap}`}
                    />
                  ))}
                </View>
                {gapDays.length > catchupDays.length ? (
                  <Text style={styles.hint} testID="clip-catchup-more">
                    {t('clipPastMore', { n: gapDays.length - catchupDays.length })}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      <ClipCaptureSheet
        key={sheetOpen ? `${targetDay}-${initialDraft?.uri ?? 'camera'}` : 'closed'}
        visible={sheetOpen}
        challenge={challenge}
        day={targetDay}
        initialDraft={initialDraft}
        onClose={closeSheet}
        onConfirm={confirmDraft}
        onPickLibrary={pickLibrary}
      />

      <MediaModal
        media={watchOpen && todayLog?.video ? { video: todayLog.video } : null}
        onClose={() => setWatchOpen(false)}
        caption={caption}
        subline={subline}
        onShare={
          todayLog?.video
            ? () => {
                void shareClipVideo(todayLog.video, `clip-tag-${day}-${today}`);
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
      marginTop: 16,
      padding: 16,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    kicker: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    day: {
      color: colors.text,
      fontSize: 21,
      fontWeight: '900',
      letterSpacing: -0.3,
      marginTop: 3,
      fontVariant: ['tabular-nums'],
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    stateTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
      lineHeight: 22,
    },
    body: {
      color: colors.muted,
      fontSize: 13.5,
      lineHeight: 19,
      fontWeight: '500',
      marginTop: 4,
    },
    doneRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
    },
    note: {
      color: colors.ok,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 10,
    },
    progressBlock: {
      marginTop: 16,
    },
    progressText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    gapText: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 6,
      fontVariant: ['tabular-nums'],
    },
    catchupToggle: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
    },
    catchupToggleText: {
      color: colors.me,
      fontSize: 13,
      fontWeight: '700',
    },
    catchupBox: {
      marginTop: -4,
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surface2,
      overflow: 'hidden',
      marginTop: 7,
    },
    fill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.me,
    },
  });
