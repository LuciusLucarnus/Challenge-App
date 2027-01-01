import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Avatar, Card, IoniconName, TugBar, TypeBadge } from '@/components/ui';
import { LivesPips } from '@/components/LivesPips';
import { formatFullDate, todayKey } from '@/lib/date';
import {
  escalationEnabled,
  escalationOutcome,
  escalationRanking,
  escalationStreak,
} from '@/lib/escalation';
import { countdownLabel, loc } from '@/lib/i18n';
import { livesDecided, livesEnabled, remainingLives } from '@/lib/lives';
import {
  isGroupChallenge,
  isSoloChallenge,
  ME,
  participantIds,
  playerName,
  rivalsOf,
} from '@/lib/players';
import {
  computeStanding,
  countdownOf,
  formatAmount,
  formatNumber,
  meBarShare,
  streakOf,
} from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

function numberSize(len: number): number {
  if (len >= 7) return 24;
  if (len >= 6) return 28;
  if (len >= 5) return 33;
  return 38;
}

export function Scoreboard({
  challenge,
  detailed = false,
}: {
  challenge: Challenge;
  detailed?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { meName, lang } = useStore();
  const t = useT();
  const standing = computeStanding(challenge);
  const cd = countdownOf(challenge);
  const { leader, gap } = standing;
  const finished = challenge.status === 'finished';
  const group = isGroupChallenge(challenge);
  const solo = isSoloChallenge(challenge);
  const ids = participantIds(challenge);
  const today = todayKey();
  const escOn = escalationEnabled(challenge);
  const esc = escOn ? escalationOutcome(challenge, today) : null;
  // Escalation challenges score days reached, not the raw amount.
  const ranking = escOn ? escalationRanking(challenge, today) : standing.ranking;
  const totals: Record<Side, number> = escOn
    ? Object.fromEntries(ranking.map((row) => [row.id, row.value]))
    : standing.totals;
  const nameOf = (side: Side) => playerName(challenge, side, meName);
  const streakText = (n: number) => (n === 1 ? t('streakDayOne') : t('streakDays', { n }));
  const streakFor = (side: Side) =>
    escOn ? escalationStreak(challenge, side, today) : streakOf(challenge, side);
  const livesOn = livesEnabled(challenge);
  const livesStart = challenge.lives?.start ?? 0;
  const lives = livesDecided(challenge);
  // Losing all lives or being the last one in decides the challenge.
  const displayLeader = lives.decided ? lives.winner : esc ? esc.winner : leader;
  const livesLead = lives.decided
    ? lives.lost.includes(ME)
      ? t('livesLostYou')
      : t('livesLostRival', { name: lives.lost.map(nameOf).join(', ') })
    : null;

  const kind = challenge.tracking;
  const checklist = kind === 'checklist';
  const bestKind = kind === 'best';
  const taskTotal = challenge.tasks.length;

  const countdownTone =
    cd.kind === 'expired'
      ? colors.danger
      : cd.kind === 'lastDay'
        ? colors.gold
        : cd.kind === 'upcoming'
          ? colors.me
          : finished
            ? colors.muted
            : colors.text;
  const countdownIcon: IoniconName =
    cd.kind === 'finished'
      ? 'checkmark-circle'
      : cd.kind === 'expired'
        ? 'alert-circle'
        : cd.kind === 'upcoming'
          ? 'calendar-outline'
          : 'time-outline';

  const unitLabel = escOn
    ? t('escDaysUnit')
    : checklist
      ? t('tasksWord')
      : challenge.type === 'points'
        ? t('unitPoints')
        : challenge.unit;
  const target = !escOn && challenge.target && challenge.target > 0 ? challenge.target : null;
  const showTarget =
    !!target &&
    (bestKind || (kind === 'sum' && (challenge.type === 'savings' || challenge.type === 'custom')));
  const targetUnit = challenge.type === 'points' ? t('ptsShort') : challenge.unit;
  const targetText = target
    ? `${formatNumber(target, lang)}${targetUnit ? ` ${targetUnit}` : ''}`
    : '';
  const valueTextOf = (value: number) =>
    checklist ? `${formatNumber(value, lang)}/${formatNumber(taskTotal, lang)}` : formatNumber(value, lang);
  const scoreTextOf = (side: Side) =>
    checklist
      ? `${valueTextOf(totals[side] ?? 0)} ${t('tasksWord')}`
      : formatAmount(challenge, totals[side] ?? 0, lang);

  const escNames = esc ? esc.firstOut.map(nameOf) : [];
  const escFirstLine =
    esc && esc.firstOutDayNumber !== null
      ? escNames.length === 1
        ? t('escFirstOutOne', { name: escNames[0], day: esc.firstOutDayNumber })
        : t('escFirstOutMany', { names: escNames.join(', '), day: esc.firstOutDayNumber })
      : null;
  const escLead = esc
    ? solo
      ? esc.failed
        ? t('escSoloLostLead', { day: esc.firstOutDayNumber ?? 0 })
        : `${t('streak')} · ${streakText(escalationStreak(challenge, ME, today))}`
      : finished
        ? esc.winner === ME
          ? t('wonByYou')
          : esc.winner
            ? t('wonByRival', { name: nameOf(esc.winner) })
            : escFirstLine ?? t('escNoneOut')
        : escFirstLine ?? t('escAllIn')
    : null;
  const leadText =
    livesLead ??
    escLead ??
    (finished
      ? leader === ME
        ? t('wonByYou')
        : leader
          ? t('wonByRival', { name: nameOf(leader) })
          : t('drawShort')
      : leader === ME
        ? t('youLead')
        : leader
          ? t('rivalLead', { name: nameOf(leader) })
          : t('tied'));
  const gapText = checklist
    ? `${formatNumber(gap, lang)} ${gap === 1 ? t('taskOne') : t('tasksWord')}`
    : formatAmount(challenge, gap, lang);
  const gapSuffix = standing.reachedFirst
    ? t('targetReached')
    : challenge.type === 'penalty' && kind === 'sum'
      ? t('gapLessPenalties', { gap: gapText })
      : t('gapAhead', { gap: gapText });

  const rivalId: Side | null = rivalsOf(challenge)[0]?.id ?? null;
  const meStreak = streakFor(ME);
  const rivalStreak = rivalId ? streakFor(rivalId) : 0;
  const escMeShare = (() => {
    const meVal = totals[ME] ?? 0;
    const otherVal = rivalId ? totals[rivalId] ?? 0 : 0;
    const sum = meVal + otherVal;
    return sum > 0 ? meVal / sum : 0.5;
  })();
  const originName = challenge.origin
    ? challenge.origin.questName ?? challenge.origin.questId ?? ''
    : '';

  const sideBlock = (side: Side) => {
    const value = totals[side] ?? 0;
    const valueText = valueTextOf(value);
    const color = displayLeader === side ? (side === ME ? colors.me : colors.rival) : colors.text;
    const pct = target ? Math.round((value / target) * 100) : 0;
    const remaining = remainingLives(challenge, side);
    const sideName = side === ME ? t('you') : nameOf(side);
    return (
      <>
        <View style={[styles.nameRow, side !== ME && { flexDirection: 'row-reverse' }]}>
          <Avatar name={side === ME ? meName : nameOf(side)} side={side} size={34} />
          <Text style={styles.name}>
            {side === ME ? t('you') : nameOf(side)}
          </Text>
        </View>
        <Text
          style={[styles.bigNumber, { color, fontSize: numberSize(valueText.length) }]}
          maxScale={1.2}
        >
          {valueText}
        </Text>
        <Text style={styles.unit}>
          {unitLabel}
        </Text>
        {showTarget && target ? (
          <Text style={styles.targetLine}>
            {t('ofTarget', { pct, target: targetText })}
          </Text>
        ) : null}
        {livesOn ? (
          <View
            testID={`scoreboard-lives-${side}`}
            accessible
            accessibilityLabel={`${sideName}: ${t('livesRemaining', {
              n: remaining,
              total: livesStart,
            })}`}
            style={[
              styles.livesBlock,
              { alignItems: side === ME ? 'flex-start' : 'flex-end' },
            ]}
          >
            <LivesPips
              total={livesStart}
              remaining={remaining}
              tone={side === ME ? 'me' : 'rival'}
              size={12}
            />
            <Text
              style={[styles.livesCount, remaining === 0 && { color: colors.danger }]}
            >
              {`${remaining}/${livesStart}`}
            </Text>
          </View>
        ) : null}
      </>
    );
  };

  const maxValue = Math.max(1, ...ranking.map((r) => r.value));

  const groupBody = (
    <>
      <View style={styles.rankList}>
        {ranking.map((row, i) => {
          const side = row.id;
          const isMe = side === ME;
          const isLeader = displayLeader === side;
          const remaining = remainingLives(challenge, side);
          const valueText = valueTextOf(row.value);
          const pct =
            showTarget && target
              ? Math.max(0, Math.min(100, (row.value / target) * 100))
              : checklist
                ? taskTotal > 0
                  ? (row.value / taskTotal) * 100
                  : 0
                : Math.max(row.value > 0 ? 5 : 0, (row.value / maxValue) * 100);
          const streak = streakFor(side);
          const accent = isMe ? colors.me : colors.rival;
          return (
            <View
              key={side}
              testID={`rank-row-${side}`}
              style={[
                styles.rankRow,
                i < ranking.length - 1 && styles.rankRowBorder,
                isLeader && {
                  backgroundColor: isMe ? colors.meSoft : colors.rivalSoft,
                },
              ]}
            >
              <View style={styles.rankCol}>
                <Text style={[styles.rankNum, isLeader && { color: accent }]}>{row.rank}</Text>
              </View>
              <Avatar name={isMe ? meName : nameOf(side)} side={side} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.rankNameRow}>
                  <Text style={styles.rankName}>
                    {isMe ? t('you') : nameOf(side)}
                  </Text>
                  {finished && isLeader ? (
                    <Ionicons name="trophy" size={13} color={colors.gold} />
                  ) : null}
                  {!finished && streak > 0 ? (
                    <View
                      style={styles.rankStreak}
                      accessibilityLabel={`${t('streak')}: ${streakText(streak)}`}
                    >
                      <Ionicons name="flame" size={11} color={colors.gold} />
                      <Text style={styles.rankStreakText}>{streak}</Text>
                    </View>
                  ) : null}
                  {livesOn ? (
                    <View
                      testID={`scoreboard-lives-${side}`}
                      accessibilityLabel={`${isMe ? t('you') : nameOf(side)}: ${t(
                        'livesRemaining',
                        { n: remaining, total: livesStart },
                      )}`}
                      style={[
                        styles.rankLives,
                        remaining === 0 && {
                          backgroundColor: colors.dangerSoft,
                          borderColor: colors.dangerBorder,
                        },
                      ]}
                    >
                      <Ionicons
                        name="heart"
                        size={11}
                        color={remaining === 0 ? colors.danger : accent}
                      />
                      <Text
                        style={[
                          styles.rankLivesText,
                          remaining === 0 && { color: colors.danger },
                        ]}
                      >
                        {`${remaining}/${livesStart}`}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.rankTrack}>
                  <View
                    style={[
                      styles.rankFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: isMe ? colors.me : isLeader ? colors.rival : colors.rivalBorder,
                      },
                    ]}
                  />
                </View>
              </View>
              <View style={styles.rankValueWrap}>
                <Text
                  style={[styles.rankValue, { color: isLeader ? accent : colors.text }]}
                  maxScale={1.2}
                >
                  {valueText}
                </Text>
                <Text style={styles.rankUnit}>
                  {unitLabel}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {showTarget && target ? (
        <Text style={styles.groupTarget}>
          {t('targetLine', { target: targetText })}
        </Text>
      ) : null}
    </>
  );

  const summaryLabel = solo
    ? `${loc(challenge.title, lang)}. ${t('you')} ${scoreTextOf(ME)} – ${leadText}`
    : group
      ? `${loc(challenge.title, lang)}. ${ranking
          .map(
            (row) =>
              `${row.rank}. ${row.id === ME ? t('you') : nameOf(row.id)} ${scoreTextOf(row.id)}`,
          )
          .join(', ')} – ${leadText}`
      : `${loc(challenge.title, lang)}. ${t('you')} ${scoreTextOf(ME)}, ${nameOf(rivalId ?? 'rival')} ${scoreTextOf(rivalId ?? 'rival')} – ${leadText}`;

  return (
    <Card accessibilityLabel={summaryLabel}>
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <TypeBadge type={challenge.type} />
          {detailed && challenge.origin ? (
            <View style={[styles.groupPill, styles.originPill]} testID="origin-sidequest">
              <Ionicons name="download-outline" size={12} color={colors.me} />
              <Text style={[styles.groupPillText, { color: colors.me }]}>
                {t('sidequestTag')}
              </Text>
            </View>
          ) : null}
          {lives.decided ? (
            <View style={[styles.groupPill, styles.lostPill]} testID="scoreboard-lives-lost">
              <Ionicons name="heart-dislike" size={12} color={colors.danger} />
              <Text style={[styles.groupPillText, { color: colors.danger }]}>
                {t('livesLostTag')}
              </Text>
            </View>
          ) : null}
          {escOn ? (
            <View style={[styles.groupPill, styles.originPill]} testID="scoreboard-escalation">
              <Ionicons name="trending-up" size={12} color={colors.me} />
              <Text style={[styles.groupPillText, { color: colors.me }]}>{t('escBadge')}</Text>
            </View>
          ) : null}
          {solo ? (
            <View style={styles.groupPill} testID="scoreboard-solo">
              <Ionicons name="person" size={12} color={colors.muted} />
              <Text style={styles.groupPillText}>{t('escSoloBadge')}</Text>
            </View>
          ) : null}
          {kind !== 'sum' ? (
            <View style={styles.groupPill} testID="scoreboard-tracking">
              <Ionicons
                name={checklist ? 'list-outline' : 'trophy-outline'}
                size={12}
                color={colors.muted}
              />
              <Text style={styles.groupPillText}>
                {checklist ? t('trackingChecklist') : t('trackingBest')}
              </Text>
            </View>
          ) : null}
          {group ? (
            <View style={styles.groupPill}>
              <Ionicons name="people" size={12} color={colors.muted} />
              <Text style={styles.groupPillText}>{t('groupBadge', { n: ids.length })}</Text>
            </View>
          ) : null}
        </View>
        <View
          style={[
            styles.countdown,
            cd.kind === 'expired' && { borderColor: colors.dangerBorder },
            cd.kind === 'lastDay' && { borderColor: colors.goldBorder },
          ]}
        >
          <Ionicons name={countdownIcon} size={13} color={countdownTone} />
          <Text style={[styles.countdownText, { color: countdownTone }]}>
            {countdownLabel(challenge, t)}
          </Text>
        </View>
      </View>

      <Text style={styles.title}>{loc(challenge.title, lang)}</Text>

      {detailed && challenge.origin && originName ? (
        <View style={styles.originRow} testID="origin-quest">
          <Ionicons name="git-branch-outline" size={13} color={colors.faint} />
          <Text style={styles.originText}>{t('sidequestQuest', { name: originName })}</Text>
        </View>
      ) : null}

      {!solo ? (
        <View style={styles.stakeRow}>
          <Ionicons name="gift-outline" size={14} color={colors.muted} />
          {loc(challenge.stake, lang) ? (
            <Text style={styles.stakeText}>
              <Text style={{ color: colors.muted }}>{t('stake')}: </Text>
              {loc(challenge.stake, lang)}
            </Text>
          ) : (
            <Text style={[styles.stakeText, { color: colors.faint }]}>{t('noStake')}</Text>
          )}
        </View>
      ) : null}

      {solo ? (
        <View style={{ marginTop: 18 }}>{sideBlock(ME)}</View>
      ) : group ? (
        <View style={{ marginTop: 16 }}>{groupBody}</View>
      ) : rivalId ? (
        <>
          <View style={styles.vsRow}>
            <View style={[styles.sideCol, { alignItems: 'flex-start' }]}>
              {sideBlock(ME)}
            </View>
            <View style={styles.vsBadge}>
              <Text style={styles.vsText}>{t('vs')}</Text>
            </View>
            <View style={[styles.sideCol, { alignItems: 'flex-end' }]}>
              {sideBlock(rivalId)}
            </View>
          </View>

          <View style={{ marginTop: 18 }}>
            <TugBar meShare={escOn ? escMeShare : meBarShare(challenge, standing)} height={12} />
          </View>
        </>
      ) : null}

      <View style={styles.leadRow}>
        {displayLeader ? (
          <View
            style={[
              styles.dot,
              { backgroundColor: displayLeader === ME ? colors.me : colors.rival },
            ]}
          />
        ) : null}
        <Text
          style={[
            styles.leadText,
            lives.decided && lives.lost.includes(ME) && { color: colors.danger },
            esc && esc.out.includes(ME) && { color: colors.danger },
          ]}
          testID="scoreboard-lead"
        >
          {leadText}
          {displayLeader && !lives.decided && !escOn && (gap > 0 || standing.reachedFirst) ? (
            <Text style={{ color: colors.muted, fontWeight: '600' }}>{`  ·  ${gapSuffix}`}</Text>
          ) : null}
        </Text>
      </View>

      {!finished && !group && !solo ? (
        <View style={styles.streakRow}>
          <View
            style={[
              styles.streakPill,
              { backgroundColor: colors.meSoft, borderColor: colors.meBorder },
            ]}
          >
            <Ionicons name="flame" size={13} color={colors.me} />
            <Text style={[styles.streakText, { color: colors.me }]}>
              {t('streak')} · {t('you')} {streakText(meStreak)}
            </Text>
          </View>
          <View
            style={[
              styles.streakPill,
              { backgroundColor: colors.rivalSoft, borderColor: colors.rivalBorder },
            ]}
          >
            <Ionicons name="flame" size={13} color={colors.rival} />
            <Text style={[styles.streakText, { color: colors.rival }]}>
              {nameOf(rivalId ?? 'rival')} {streakText(rivalStreak)}
            </Text>
          </View>
        </View>
      ) : null}

      {detailed ? (
        <View style={styles.datesRow}>
          <Ionicons name="calendar-outline" size={13} color={colors.faint} />
          <Text style={styles.datesText}>
            {t('startedShort', { date: formatFullDate(challenge.startDate, lang) })}
          </Text>
          <Text style={styles.datesText}>·</Text>
          <Text style={styles.datesText}>
            {t('endsShort', { date: formatFullDate(challenge.endDate, lang) })}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  groupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  groupPillText: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
  },
  lostPill: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  originPill: {
    backgroundColor: colors.meSoft,
    borderColor: colors.meBorder,
  },
  originRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  originText: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
    flexShrink: 1,
  },
  livesBlock: {
    marginTop: 7,
    maxWidth: '100%',
  },
  livesCount: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  rankLives: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rankLivesText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '800',
  },
  title: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '900',
    lineHeight: 30,
    marginTop: 14,
    letterSpacing: -0.3,
  },
  stakeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
  },
  stakeText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    lineHeight: 19,
  },
  vsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 20,
    gap: 8,
  },
  sideCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  name: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  bigNumber: {
    fontWeight: '900',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 1,
    textTransform: 'uppercase',
  },
  targetLine: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  vsBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  vsText: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  rankList: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  rankRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rankCol: {
    width: 20,
    alignItems: 'center',
  },
  rankNum: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  rankNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  rankName: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  rankStreak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  rankStreakText: {
    color: colors.gold,
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  rankTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface3,
    overflow: 'hidden',
  },
  rankFill: {
    height: 6,
    borderRadius: radius.pill,
  },
  rankValueWrap: {
    minWidth: 58,
    alignItems: 'flex-end',
  },
  rankValue: {
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    maxWidth: 86,
  },
  rankUnit: {
    color: colors.faint,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  groupTarget: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'right',
  },
  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  leadText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
    lineHeight: 19,
  },
  streakRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 12,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  streakText: {
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  datesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  datesText: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '600',
  },
});
