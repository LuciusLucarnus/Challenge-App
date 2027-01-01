import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChecklistCard } from '@/components/ChecklistCard';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { DailyClipCard } from '@/components/DailyClipCard';
import { EscalationCard } from '@/components/EscalationCard';
import { FilmCard } from '@/components/FilmCard';
import { InviteCard } from '@/components/InviteCard';
import { LivesCard } from '@/components/LivesCard';
import { LogSheet } from '@/components/LogSheet';
import { MediaModal } from '@/components/MediaModal';
import { MediaPicker } from '@/components/MediaPicker';
import { MediaThumb } from '@/components/MediaThumb';
import { MonthlyRecapCard } from '@/components/MonthlyRecapCard';
import { ReminderCard } from '@/components/ReminderCard';
import { ReviewBar } from '@/components/ReviewBar';
import { Scoreboard } from '@/components/Scoreboard';
import { SeriesCard } from '@/components/SeriesCard';
import { TodayCard } from '@/components/TodayCard';
import { TrackerChart } from '@/components/TrackerChart';
import { TrackingSettingsCard } from '@/components/TrackingSettingsCard';
import { WrappedEntryCard } from '@/components/WrappedEntryCard';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  IconButton,
  SectionLabel,
  Sheet,
  TypeBadge,
} from '@/components/ui';
import { dayKey, formatDay, formatFullDate } from '@/lib/date';
import { clipDayNumber, clipPlanDays } from '@/lib/clips';
import {
  escalationBestStreak,
  escalationDays,
  escalationDoneDays,
  escalationEnabled,
  escalationOutcome,
} from '@/lib/escalation';
import { loc } from '@/lib/i18n';
import { shareClipVideo } from '@/lib/media';
import { livesDecided, livesEnabled } from '@/lib/lives';
import {
  defaultReviewer,
  isGroupChallenge,
  isParticipant,
  isSoloChallenge,
  ME,
  participantIds,
  playerLabel,
  playerName,
} from '@/lib/players';
import { computeStanding, countdownOf, formatAmount } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  entryValue,
  mediaOf,
  usesChecklist,
  usesDailyTasks,
  usesPenaltySheet,
  usesValueSheet,
  validTaskIds,
} from '@/lib/tracking';
import { LogMedia, Side } from '@/lib/types';

export default function ChallengeDetailScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const {
    challenges,
    meName,
    lang,
    finishChallenge,
    deleteLog,
    reviewLog,
    setLogMedia,
    toggleStarterTask,
    archiveChallenge,
    restoreChallenge,
  } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [todaySide, setTodaySide] = useState<Side>('me');
  const [logSide, setLogSide] = useState<Side>('me');
  const [mediaView, setMediaView] = useState<{ logId: string; media: LogMedia } | null>(null);
  const [attachLogId, setAttachLogId] = useState<string | null>(null);
  const [attachPreview, setAttachPreview] = useState(false);

  const challenge = challenges.find((c) => c.id === id);

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!challenge) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
        <View style={{ alignSelf: 'flex-start' }}>
          <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
        </View>
        <Card style={{ marginTop: 24 }}>
          <EmptyState icon="help-circle-outline" title={t('notFound')} text={t('notFoundText')}>
            <Button label={t('toHome')} icon="home-outline" onPress={() => router.replace('/')} />
          </EmptyState>
        </Card>
      </View>
    );
  }

  const finished = challenge.status === 'finished';
  const expired = !finished && countdownOf(challenge).kind === 'expired';
  const standing = computeStanding(challenge);
  const outcome = livesDecided(challenge);
  const solo = isSoloChallenge(challenge);
  const escOn = escalationEnabled(challenge);
  const escOutcome = escOn ? escalationOutcome(challenge) : null;
  // Escalation challenges are decided by the last player in, never by totals.
  const winner = escOutcome ? escOutcome.winner : outcome.winner ?? standing.leader;
  const lost = outcome.decided;
  const group = isGroupChallenge(challenge);
  const escSolo = escOn && solo;
  const escSoloLost = !!escSolo && !!escOutcome?.failed;
  const winnerName = winner ? playerName(challenge, winner, meName) : null;
  const loserLabel = winner
    ? group
      ? participantIds(challenge)
          .filter((side) => side !== winner)
          .map((side) => playerName(challenge, side, meName))
          .join(', ')
      : winner === ME
        ? challenge.rivalName
        : meName
    : '';
  const finishedDay = challenge.finishedAt
    ? dayKey(new Date(challenge.finishedAt))
    : challenge.endDate;
  const logs = [...challenge.logs].sort((a, b) => b.at.localeCompare(a.at));
  // History of an escalation challenge shows the day each player was knocked out.
  const escMissed = escOutcome
    ? escOutcome.misses.map((m) => ({ side: m.side, day: m.day, dayNumber: m.dayNumber }))
    : [];
  type HistoryItem =
    | { kind: 'log'; log: (typeof logs)[number]; day: string; at: string }
    | { kind: 'missed'; side: Side; day: string; dayNumber: number };
  const history: HistoryItem[] = [
    ...logs.map((log) => ({ kind: 'log' as const, log, day: log.day, at: log.at })),
    ...escMissed.map((m) => ({ kind: 'missed' as const, ...m })),
  ].sort((a, b) => {
    if (a.day !== b.day) return b.day.localeCompare(a.day);
    if (a.kind !== b.kind) return a.kind === 'missed' ? 1 : -1;
    if (a.kind === 'log' && b.kind === 'log') return b.at.localeCompare(a.at);
    return 0;
  });
  const stakeText = loc(challenge.stake, lang);
  const streakWord = (n: number) => (n === 1 ? t('streakDayOne') : t('streakDays', { n }));
  const escNames = escOutcome ? escOutcome.firstOut.map((side) => playerName(challenge, side, meName)) : [];
  const escFirstOutLine =
    escOutcome && escOutcome.firstOutDayNumber !== null
      ? escNames.length === 1
        ? t('escFirstOutOne', { name: escNames[0], day: escOutcome.firstOutDayNumber })
        : t('escFirstOutMany', { names: escNames.join(', '), day: escOutcome.firstOutDayNumber })
      : null;
  // Result line of an escalation challenge: who missed first, or the solo streak.
  const escResultLine = escOutcome
    ? solo
      ? escOutcome.failed
        ? t('escSoloLostBody', {
            day: escOutcome.firstOutDayNumber ?? 0,
            date: formatDay(escOutcome.firstOutDay ?? challenge.startDate, lang),
            streak: streakWord(escalationBestStreak(challenge, ME)),
          })
        : t('escSoloDoneBody', {
            done: escalationDoneDays(challenge, ME),
            total: escalationDays(challenge),
            streak: streakWord(escalationBestStreak(challenge, ME)),
          })
      : escFirstOutLine ?? t('escNoneOut')
    : null;
  const editable = !finished;
  const attachLog = attachLogId
    ? challenge.logs.find((l) => l.id === attachLogId) ?? null
    : null;
  const mediaLog = mediaView ? challenge.logs.find((l) => l.id === mediaView.logId) : undefined;
  const mediaIsClip = mediaLog?.clip === true;
  const mediaClipTotal = clipPlanDays(challenge);
  const mediaClipDay = mediaLog
    ? Math.min(mediaClipTotal, Math.max(1, clipDayNumber(challenge, mediaLog.day)))
    : 1;
  const shareViewedClip =
    mediaIsClip && mediaLog?.video
      ? () => {
          const video = mediaLog?.video;
          if (video) {
            void shareClipVideo(video, `clip-tag-${mediaClipDay}-${mediaLog?.day ?? ''}`);
          }
        }
      : undefined;
  const checklistMode = usesChecklist(challenge);
  const dailyMode = usesDailyTasks(challenge);
  const logSheetMode = usesValueSheet(challenge) || usesPenaltySheet(challenge);

  const confirmFinish = () => {
    finishChallenge(challenge.id);
    setFinishOpen(false);
    scrollToTop();
  };

  const starterDone = challenge.starterDone ?? [];

  const renderLog = (log: (typeof logs)[number], idx: number, count: number) => {
    const isMe = log.side === ME;
    const name = playerLabel(challenge, log.side, meName, t('you'));
    const authorName = isMe ? meName : name;
    const reviewerSide =
      log.review && isParticipant(challenge, log.review.by)
        ? log.review.by
        : defaultReviewer(challenge, log.side);
    const reviewerName =
      reviewerSide === ME ? meName : playerName(challenge, reviewerSide, meName);
    let valueColor = isMe ? colors.me : colors.rival;
    if (challenge.type === 'penalty') valueColor = colors.danger;

    const amountText = checklistMode
      ? t('taskCount', {
          done: log.taskIds ? validTaskIds(challenge, log.taskIds).length : 0,
          total: challenge.tasks.length,
        })
      : formatAmount(challenge, entryValue(challenge, log), lang);
    const noteText = log.note ? loc(log.note, lang) : '';
    const done = log.taskIds?.length ?? 0;
    const media = mediaOf(log);
    const disputed = log.review?.status === 'disputed';

    // Daily clips carry their date, day number and a play symbol.
    if (log.clip) {
      const total = clipPlanDays(challenge);
      const dayNum = Math.min(total, Math.max(1, clipDayNumber(challenge, log.day)));
      return (
        <View
          key={log.id}
          testID={`log-row-${log.id}`}
          style={[styles.logRow, idx < count - 1 && styles.logRowBorder]}
        >
          <View style={styles.logHead}>
            <Avatar name={authorName} side={log.side} size={32} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.logName}>{name}</Text>
              <Text style={styles.logDetail} testID={`clip-log-detail-${log.id}`}>
                <Text style={{ color: valueColor, fontWeight: '800' }}>
                  {t('clipCaption', { day: dayNum, total, date: formatDay(log.day, lang) })}
                </Text>
              </Text>
            </View>
          </View>
          {media ? (
            <View style={styles.logFoot}>
              <Pressable
                onPress={() => setMediaView({ logId: log.id, media })}
                accessibilityRole="button"
                accessibilityLabel={`${t('playVideo')}, ${t('clipDayProgress', { day: dayNum, total })}`}
                testID={`log-photo-${log.id}`}
                style={({ pressed }) => [styles.thumbWrap, pressed && { opacity: 0.8 }]}
              >
                <MediaThumb media={media} size={52} />
              </Pressable>
            </View>
          ) : null}
        </View>
      );
    }

    return (
      <View
        key={log.id}
        testID={`log-row-${log.id}`}
        style={[
          styles.logRow,
          idx < count - 1 && styles.logRowBorder,
          disputed && styles.logRowDisputed,
        ]}
      >
        <View style={styles.logHead}>
          <Avatar name={authorName} side={log.side} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.logName}>
              {name}
            </Text>
            <Text style={styles.logDetail}>
              <Text style={{ color: valueColor, fontWeight: '800' }}>{amountText}</Text>
              {dailyMode
                ? ` · ${t('taskCount', { done, total: challenge.tasks.length })}`
                : !checklistMode && noteText
                  ? ` · ${noteText}`
                  : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={styles.logDate}>{formatDay(log.day, lang)}</Text>
            {!finished ? (
              <IconButton
                icon="trash-outline"
                size={28}
                onPress={() => deleteLog(challenge.id, log.id)}
                color={colors.faint}
                bg="transparent"
                borderColor="transparent"
                accessibilityLabel={t('deleteEntry')}
                testID={`log-delete-${log.id}`}
              />
            ) : null}
          </View>
        </View>

        {media || (editable && !checklistMode) || log.review ? (
          <View style={styles.logFoot}>
            {media ? (
              <Pressable
                onPress={() => setMediaView({ logId: log.id, media })}
                accessibilityRole="button"
                accessibilityLabel={log.video ? t('playVideo') : t('viewPhoto')}
                testID={`log-photo-${log.id}`}
                style={({ pressed }) => [styles.thumbWrap, pressed && { opacity: 0.8 }]}
              >
                <MediaThumb media={media} size={52} />
                {!log.video ? (
                  <View style={styles.thumbExpand}>
                    <Ionicons name="expand-outline" size={11} color={colors.text} />
                  </View>
                ) : null}
              </Pressable>
            ) : editable && !checklistMode ? (
              <Pressable
                onPress={() => setAttachLogId(log.id)}
                accessibilityRole="button"
                accessibilityLabel={t('addProof')}
                testID={`log-add-photo-${log.id}`}
                style={({ pressed }) => [styles.addPhotoChip, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="attach-outline" size={15} color={colors.muted} />
                <Text style={styles.addPhotoText}>{t('addProof')}</Text>
              </Pressable>
            ) : null}
            {solo ? null : (
              <View style={{ flexShrink: 1 }}>
                <ReviewBar
                  log={log}
                  reviewerName={reviewerName}
                  editable={editable}
                  onChange={(status) => reviewLog(challenge.id, log.id, status)}
                />
              </View>
            )}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingTop: insets.top + 10,
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
          <View style={{ flex: 1 }} />
          <IconButton
            icon="person-outline"
            onPress={() => router.push('/profile')}
            color={colors.muted}
            bg="transparent"
            borderColor="transparent"
            accessibilityLabel={t('tabProfile')}
          />
        </View>

        {finished ? (
          <Card
            style={[
              styles.winnerCard,
              winner === 'me' && {
                backgroundColor: colors.meSoft,
                borderColor: colors.meBorder,
              },
              winner === 'rival' && {
                backgroundColor: colors.rivalSoft,
                borderColor: colors.rivalBorder,
              },
              escSolo &&
                !escSoloLost && {
                  backgroundColor: colors.meSoft,
                  borderColor: colors.meBorder,
                },
              escSoloLost && {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
              },
            ]}
          >
            <View
              style={[
                styles.trophyCircle,
                {
                  backgroundColor: winner
                    ? winner === 'me'
                      ? colors.meSoft
                      : colors.rivalSoft
                    : escSolo
                      ? escSoloLost
                        ? colors.surface
                        : colors.meSoft
                      : colors.surface2,
                },
              ]}
            >
              <Ionicons
                name={escSolo ? (escSoloLost ? 'close-circle' : 'flame') : winner ? 'trophy' : 'swap-horizontal'}
                size={28}
                color={
                  escSolo
                    ? escSoloLost
                      ? colors.danger
                      : colors.me
                    : winner === 'me'
                      ? colors.me
                      : winner === 'rival'
                        ? colors.rival
                        : colors.muted
                }
              />
            </View>
            <Text style={styles.winnerTitle} testID="winner-title">
              {escSolo
                ? escSoloLost
                  ? t('escLostTitle')
                  : t('escSoloWonTitle')
                : winner === ME
                  ? t('winnerYou')
                  : winner
                    ? t('winnerRival', { name: winnerName ?? '' })
                    : t('winnerDraw')}
            </Text>
            {escResultLine ? (
              <Text
                style={[styles.winnerSub, escSoloLost && { color: colors.danger }]}
                testID="escalation-result-line"
              >
                {escResultLine}
              </Text>
            ) : (
              <Text style={styles.winnerSub}>
                {winner
                  ? stakeText
                    ? t('winnerStake', { loser: loserLabel, stake: stakeText })
                    : t('noStake')
                  : stakeText
                    ? t('winnerDrawStake')
                    : t('winnerDrawNoStake')}
              </Text>
            )}
            <Text style={styles.winnerDate}>
              {t('finishedOn', { date: formatFullDate(finishedDay, lang) })}
            </Text>
            {challenge.archivedAt ? (
              <View style={styles.archivePill} testID="archived-pill">
                <Ionicons name="archive-outline" size={13} color={colors.muted} />
                <Text style={styles.archivePillText}>{t('archiveArchivedTag')}</Text>
              </View>
            ) : null}
            <Button
              label={t('shareResult')}
              icon="share-social-outline"
              onPress={() => router.push({ pathname: '/share/[id]', params: { id: challenge.id } })}
              style={{ marginTop: 16, alignSelf: 'stretch' }}
            />
            {challenge.archivedAt ? (
              <Button
                label={t('archiveRestoreDetail')}
                icon="arrow-undo-outline"
                variant="secondary"
                onPress={() => restoreChallenge(challenge.id)}
                testID="restore-challenge"
                style={{ marginTop: 8, alignSelf: 'stretch' }}
              />
            ) : (
              <Button
                label={t('archiveAction')}
                icon="archive-outline"
                variant="secondary"
                onPress={() => archiveChallenge(challenge.id)}
                testID="archive-challenge"
                style={{ marginTop: 8, alignSelf: 'stretch' }}
              />
            )}
            <Button
              label={t('newChallenge')}
              icon="add"
              variant="secondary"
              onPress={() => router.push('/new')}
              style={{ marginTop: 8, alignSelf: 'stretch' }}
            />
          </Card>
        ) : null}

        <View style={{ marginTop: finished ? 14 : 6 }}>
          <Scoreboard challenge={challenge} detailed />
        </View>

        <WrappedEntryCard challenge={challenge} />

        {livesEnabled(challenge) ? (
          <LivesCard challenge={challenge} readOnly={finished} disabled={expired || lost} />
        ) : null}

        {challenge.type !== 'points' && !checklistMode && challenge.tasks.length > 0 ? (
          <Card style={styles.starterCard} testID="starter-tasks">
            <View style={styles.starterHead}>
              <Text style={styles.starterTitle}>{t('starterTasksTitle')}</Text>
              <Text style={styles.starterCount}>
                {t('starterTasksProgress', {
                  done: starterDone.filter((sid) => challenge.tasks.some((task) => task.id === sid))
                    .length,
                  total: challenge.tasks.length,
                })}
              </Text>
            </View>
            {challenge.tasks.map((task) => {
              const done = starterDone.includes(task.id);
              return (
                <Pressable
                  key={task.id}
                  onPress={() => toggleStarterTask(challenge.id, task.id)}
                  disabled={finished}
                  accessibilityRole="checkbox"
                  aria-checked={done}
                  accessibilityState={{ checked: done, disabled: finished }}
                  accessibilityLabel={loc(task.title, lang)}
                  testID={`starter-task-${task.id}`}
                  style={({ pressed }) => [
                    styles.starterRow,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Ionicons
                    name={done ? 'checkmark-circle' : 'ellipse-outline'}
                    size={21}
                    color={done ? colors.me : colors.faint}
                  />
                  <Text
                    style={[
                      styles.starterText,
                      done && {
                        color: colors.muted,
                        textDecorationLine: 'line-through',
                      },
                    ]}
                  >
                    {loc(task.title, lang)}
                  </Text>
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        {expired ? (
          <Card style={styles.expiredCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="alert-circle" size={20} color={colors.danger} />
              <Text style={styles.expiredTitle}>{t('timeUp')}</Text>
            </View>
            <Text style={styles.expiredText}>{t('timeUpBody')}</Text>
            <Button
              label={t('finishCta')}
              icon="flag-outline"
              onPress={() => setFinishOpen(true)}
              style={{ marginTop: 14 }}
            />
          </Card>
        ) : null}

        {checklistMode ? (
          <ChecklistCard
            key={challenge.id}
            challenge={challenge}
            readOnly={finished || expired || lost}
            showSideSwitch
            side={todaySide}
            onSideChange={setTodaySide}
          />
        ) : null}

        {!finished && !expired && !lost ? (
          <>
            {challenge.dailyClip ? (
              <DailyClipCard
                key={challenge.id}
                challenge={challenge}
                side={todaySide}
                onSideChange={setTodaySide}
                showSideSwitch
              />
            ) : null}
            {escOn ? (
              <EscalationCard
                key={challenge.id}
                challenge={challenge}
                side={todaySide}
                onSideChange={setTodaySide}
                showSideSwitch
                onAdd={(side) => {
                  setLogSide(side);
                  setLogOpen(true);
                }}
              />
            ) : dailyMode ? (
              <TodayCard
                key={challenge.id}
                challenge={challenge}
                side={todaySide}
                onSideChange={setTodaySide}
                showSideSwitch
              />
            ) : logSheetMode ? (
              <Button
                label={t('addEntry')}
                icon="add"
                onPress={() => setLogOpen(true)}
                style={{ marginTop: 16 }}
              />
            ) : null}
            <View style={styles.demoHint}>
              <Ionicons name="information-circle-outline" size={14} color={colors.faint} />
              <Text style={styles.demoHintText}>{t('demoHint')}</Text>
            </View>
            <View style={styles.demoHint}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.faint} />
              <Text style={styles.demoHintText}>{t('reviewHint')}</Text>
            </View>

            <ReminderCard challenge={challenge} />
          </>
        ) : null}

        {challenge.dailyClip ? <FilmCard challenge={challenge} side={todaySide} /> : null}

        {!finished ? <TrackingSettingsCard challenge={challenge} /> : null}

        <View style={{ marginTop: 18 }}>
          <InviteCard challenge={challenge} />
        </View>

        <View style={{ marginTop: 14 }}>
          <TrackerChart challenge={challenge} />
        </View>

        <SeriesCard challenge={challenge} />

        <MonthlyRecapCard challenge={challenge} />

        <View style={styles.historyHead}>
          <SectionLabel>{t('history')}</SectionLabel>
          <TypeBadge type={challenge.type} />
        </View>

        {history.length === 0 ? (
          <Card style={{ paddingVertical: 18 }}>
            <Text style={{ color: colors.muted, fontSize: 14 }}>{t('noLogs')}</Text>
          </Card>
        ) : (
          <Card style={styles.logsCard}>
            {history.map((item, idx) =>
              item.kind === 'log' ? (
                <React.Fragment key={item.log.id}>
                  {renderLog(item.log, idx, history.length)}
                </React.Fragment>
              ) : (
                <View
                  key={`missed-${item.side}-${item.day}`}
                  testID={`log-missed-${item.side}-${item.day}`}
                  style={[
                    styles.logRow,
                    styles.logRowMissed,
                    idx < history.length - 1 && styles.logRowBorder,
                  ]}
                >
                  <View style={styles.logHead}>
                    <View style={styles.missedIcon}>
                      <Ionicons name="close-circle" size={22} color={colors.danger} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.logName}>
                        {playerLabel(challenge, item.side, meName, t('you'))}
                      </Text>
                      <Text style={styles.logDetail}>
                        <Text style={{ color: colors.danger, fontWeight: '800' }}>
                          {t('escMissedRow', {
                            day: item.dayNumber,
                            date: formatDay(item.day, lang),
                          })}
                        </Text>
                      </Text>
                    </View>
                  </View>
                </View>
              ),
            )}
          </Card>
        )}

        {!finished && !expired ? (
          <Button
            label={t('finishCta')}
            icon="flag-outline"
            variant="danger"
            onPress={() => setFinishOpen(true)}
            style={{ marginTop: 20 }}
          />
        ) : null}
      </ScrollView>

      <LogSheet
        challenge={!finished && (logSheetMode || escOn) ? challenge : null}
        visible={logOpen}
        initialSide={logSide}
        onClose={() => setLogOpen(false)}
      />

      <ConfirmSheet
        visible={finishOpen}
        title={t('finishTitle')}
        body={t('finishBody')}
        confirmLabel={t('finishConfirm')}
        onClose={() => setFinishOpen(false)}
        onConfirm={confirmFinish}
      />

      <Sheet
        visible={!!attachLog}
        onClose={() => {
          setAttachLogId(null);
          setAttachPreview(false);
        }}
        title={t('proofTitle')}
      >
        {attachLog ? (
          <>
            <Text style={styles.attachHint}>{t('proofHint')}</Text>
            <MediaPicker
              media={mediaOf(attachLog)}
              onChange={(next) => setLogMedia(challenge.id, attachLog.id, next)}
              onPreview={mediaOf(attachLog) ? () => setAttachPreview(true) : undefined}
              testIDPrefix="proof"
            />
          </>
        ) : null}
      </Sheet>

      <MediaModal
        media={mediaView?.media ?? null}
        onClose={() => setMediaView(null)}
        onRemove={
          editable && mediaView && !mediaIsClip
            ? () => {
                setLogMedia(challenge.id, mediaView.logId, undefined);
                setMediaView(null);
              }
            : undefined
        }
        caption={
          mediaIsClip
            ? t('clipCaption', {
                day: mediaClipDay,
                total: mediaClipTotal,
                date: mediaLog ? formatDay(mediaLog.day, lang) : '',
              })
            : undefined
        }
        subline={mediaIsClip ? loc(challenge.title, lang) : undefined}
        onShare={shareViewedClip}
      />

      <MediaModal
        media={attachPreview && attachLog ? mediaOf(attachLog) ?? null : null}
        onClose={() => setAttachPreview(false)}
      />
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
    marginBottom: 12,
  },
  winnerCard: {
    alignItems: 'center',
    paddingVertical: 24,
    marginBottom: 14,
    borderRadius: 24,
  },
  trophyCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  winnerTitle: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  winnerSub: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
    paddingHorizontal: 8,
  },
  winnerDate: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 8,
  },
  archivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  archivePillText: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
  },
  starterCard: {
    marginTop: 14,
    padding: 15,
  },
  starterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  starterTitle: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '900',
  },
  starterCount: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  starterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 8,
  },
  starterText: {
    flex: 1,
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  expiredCard: {
    marginTop: 16,
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  expiredTitle: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: '900',
  },
  expiredText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  demoHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  demoHintText: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  historyHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 26,
    marginBottom: 10,
    gap: 10,
  },
  logsCard: {
    paddingVertical: 2,
    paddingHorizontal: 0,
    borderRadius: 20,
    overflow: 'hidden',
  },
  logRow: {
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  logRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  logRowDisputed: {
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.danger,
    paddingLeft: 10,
  },
  logRowMissed: {
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.danger,
    paddingLeft: 10,
  },
  missedIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 9,
  },
  thumbWrap: {
    position: 'relative',
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumbExpand: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    padding: 3,
    borderRadius: 7,
    backgroundColor: colors.overlay,
  },
  addPhotoChip: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addPhotoText: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '800',
  },
  attachHint: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  logName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  logDetail: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 18,
  },
  logDate: {
    color: colors.faint,
    fontSize: 11.5,
    fontWeight: '600',
  },
});
