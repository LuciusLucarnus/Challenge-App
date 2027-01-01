import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { dayKey, formatDay, formatFullDate, todayKey } from '@/lib/date';
import {
  escalationBestStreak,
  escalationDays,
  escalationDoneDays,
  escalationEnabled,
  escalationOutcome,
  escalationRanking,
} from '@/lib/escalation';
import { loc } from '@/lib/i18n';
import { livesDecided } from '@/lib/lives';
import { isGroupChallenge, isSoloChallenge, ME, participantIds, playerName } from '@/lib/players';
import { computeStanding, formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

function headlineSize(len: number): number {
  if (len >= 22) return 21;
  if (len >= 17) return 25;
  if (len >= 13) return 29;
  return 34;
}

function numberSize(len: number): number {
  if (len >= 7) return 24;
  if (len >= 6) return 28;
  if (len >= 5) return 33;
  return 38;
}

/**
 * Shareable result card for a finished challenge: winner, loser, final score
 * and stake on a clean dark card. Without extra native libraries this is a
 * screen made for screenshots (or the OS screenshot tool).
 */
export function ResultCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { meName, lang } = useStore();
  const t = useT();
  const standing = computeStanding(challenge);
  const escOn = escalationEnabled(challenge);
  const esc = escOn ? escalationOutcome(challenge) : null;
  const solo = isSoloChallenge(challenge);
  const winner = esc ? esc.winner : livesDecided(challenge).winner ?? standing.leader;
  const group = isGroupChallenge(challenge);
  const ids = participantIds(challenge);
  const today = todayKey();
  // Escalation challenges score days reached, not the raw amount.
  const ranking = escOn ? escalationRanking(challenge, today) : standing.ranking;
  const totalOf = (side: string) =>
    escOn ? escalationDoneDays(challenge, side, today) : standing.totals[side] ?? 0;

  const nameOf = (side: string) => (side === ME ? meName : playerName(challenge, side, meName));
  const winnerName = winner ? nameOf(winner) : null;
  const loserNames = winner ? ids.filter((id) => id !== winner).map(nameOf) : [];
  const loserName = loserNames.join(', ');
  const streakWord = (n: number) => (n === 1 ? t('streakDayOne') : t('streakDays', { n }));

  const headline =
    esc && solo
      ? esc.failed
        ? t('escLostTitle')
        : t('escSoloWonTitle')
      : winnerName
        ? t('shareWinner', { name: winnerName })
        : t('shareDraw');
  const subline = esc
    ? solo
      ? esc.failed
        ? t('escSoloLostBody', {
            day: esc.firstOutDayNumber ?? 0,
            date: formatDay(esc.firstOutDay ?? challenge.startDate, lang),
            streak: streakWord(escalationBestStreak(challenge, ME, today)),
          })
        : t('escSoloDoneBody', {
            done: escalationDoneDays(challenge, ME, today),
            total: escalationDays(challenge),
            streak: streakWord(escalationBestStreak(challenge, ME, today)),
          })
      : esc.firstOut.length > 0 && esc.firstOutDayNumber !== null
        ? esc.firstOut.length === 1
          ? t('escFirstOutOne', { name: nameOf(esc.firstOut[0]), day: esc.firstOutDayNumber })
          : t('escFirstOutMany', {
              names: esc.firstOut.map(nameOf).join(', '),
              day: esc.firstOutDayNumber,
            })
        : t('escNoneOut')
    : winnerName
      ? t('shareAgainst', { name: loserName })
      : group
        ? t('shareGroupCount', { n: ids.length })
        : t('shareDrawPair', { a: meName, b: challenge.rivalName });

  const checklist = challenge.tracking === 'checklist';
  const taskTotal = challenge.tasks.length;
  const unitLabel = escOn
    ? t('escDaysUnit')
    : checklist
      ? t('tasksWord')
      : challenge.type === 'points'
        ? t('unitPoints')
        : challenge.unit;
  const valueText = (value: number) =>
    checklist && !escOn
      ? `${formatNumber(value, lang)}/${formatNumber(taskTotal, lang)}`
      : formatNumber(value, lang);
  const stakeText = loc(challenge.stake, lang);
  const title = loc(challenge.title, lang);
  const finishedDay = challenge.finishedAt
    ? dayKey(new Date(challenge.finishedAt))
    : challenge.endDate;

  const meValue = valueText(totalOf(ME));
  const rivalValue = valueText(totalOf('rival'));
  const scoreLabel = solo
    ? `${meName} ${meValue} ${unitLabel}`.trim()
    : group
      ? ranking
          .map(
            (row) =>
              `${row.rank}. ${row.id === ME ? `${t('you')} (${meName})` : nameOf(row.id)} ${valueText(
                row.value,
              )} ${checklist ? '' : unitLabel}`.trim(),
          )
          .join(', ')
      : `${meName} ${meValue} ${checklist ? '' : unitLabel}, ${challenge.rivalName} ${rivalValue} ${checklist ? '' : unitLabel}`.replace(/ ,/g, ',');
  const cardLabel = `${headline}, ${subline}. ${t('shareFinalScore')}: ${scoreLabel}`;

  return (
    <View style={styles.card} testID="result-card" accessible accessibilityLabel={cardLabel}>
      <View style={styles.glow} pointerEvents="none" />

      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.brandTile}>
            <Text style={styles.brandTileText}>27</Text>
          </View>
          <Text style={styles.brandText}>DUELL</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('shareBadge').toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <View
          style={[
            styles.trophyRing,
            !winner && { backgroundColor: colors.surface2, borderColor: colors.borderStrong },
          ]}
        >
          <Ionicons
            name={winner ? 'trophy' : 'swap-horizontal'}
            size={34}
            color={winner ? colors.coral : colors.muted}
          />
        </View>
        <Text style={[styles.headline, { fontSize: headlineSize(headline.length) }]}>
          {headline}
        </Text>
        <Text style={styles.subline}>{subline}</Text>
      </View>

      <View style={styles.scoreBox}>
        <Text style={styles.boxLabel}>{t('shareFinalScore').toUpperCase()}</Text>
        {group ? (
          <View>
            {ranking.map((row, i) => {
              const isMe = row.id === ME;
              const isWinner = row.id === winner;
              const value = valueText(row.value);
              return (
                <View
                  key={row.id}
                  testID={`result-row-${row.id}`}
                  style={[
                    styles.resultRow,
                    i > 0 && styles.resultRowBorder,
                    isWinner && styles.resultRowWinner,
                  ]}
                >
                  <Text style={[styles.resultRank, isWinner && { color: colors.coral }]}>
                    {row.rank}
                  </Text>
                  <Text style={styles.resultName}>
                    {isMe ? `${t('you')} (${meName})` : nameOf(row.id)}
                    {isWinner ? '  🏆' : ''}
                  </Text>
                  <Text
                    style={[
                      styles.resultValue,
                      { color: isWinner ? (isMe ? colors.me : colors.coral) : colors.text },
                    ]}
                  >
                    {value}
                  </Text>
                  <Text style={styles.resultUnit}>{unitLabel}</Text>
                </View>
              );
            })}
          </View>
        ) : (
        <View style={styles.scoreRow}>
          <View style={styles.sideCol}>
            <Text style={styles.sideName}>
              {meName}
            </Text>
            <Text
              style={[
                styles.scoreNumber,
                {
                  color: winner === 'me' ? colors.me : colors.text,
                  fontSize: numberSize(meValue.length),
                },
              ]}
              maxScale={1.2}
            >
              {meValue}
            </Text>
            <Text style={styles.unit}>
              {unitLabel}
            </Text>
          </View>
          {solo ? null : (
            <>
              <View style={styles.vsBadge}>
                <Text style={styles.vsText}>{t('vs')}</Text>
              </View>
              <View style={styles.sideCol}>
                <Text style={styles.sideName}>
                  {challenge.rivalName}
                </Text>
                <Text
                  style={[
                    styles.scoreNumber,
                    {
                      color: winner === 'rival' ? colors.rival : colors.text,
                      fontSize: numberSize(rivalValue.length),
                    },
                  ]}
                  maxScale={1.2}
                >
                  {rivalValue}
                </Text>
                <Text style={styles.unit}>
                  {unitLabel}
                </Text>
              </View>
            </>
          )}
        </View>
        )}
      </View>

      <View style={styles.stakeBox}>
        <View style={styles.stakeIcon}>
          <Ionicons name="gift-outline" size={18} color={colors.coral} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.stakeLabel}>
            {winnerName
              ? t('shareStakeFor', { name: loserName })
              : t('stake')}
          </Text>
          <Text style={styles.stakeValue}>
            {stakeText || (winnerName || solo ? t('shareNoStake') : t('winnerDrawNoStake'))}
          </Text>
          {!solo && !winnerName && stakeText ? (
            <Text style={styles.stakeNote}>{t('winnerDrawStake')}</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.challengeTitle}>
          {title}
        </Text>
        <Text style={styles.dateText}>
          {t('finishedOn', { date: formatFullDate(finishedDay, lang) })}
        </Text>
        <View style={styles.madeRow}>
          <View style={styles.madeDot} />
          <Text style={styles.madeText}>{t('shareMadeWith')}</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    top: -120,
    alignSelf: 'center',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: colors.coralSoft,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandTile: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTileText: {
    color: colors.meText,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  brandText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 2.4,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: colors.coralBorder,
  },
  badgeText: {
    color: colors.coral,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1,
  },
  hero: {
    alignItems: 'center',
    marginTop: 22,
  },
  trophyRing: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.coralSoft,
    borderWidth: 1.5,
    borderColor: colors.coralBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  headline: {
    color: colors.text,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
    lineHeight: 38,
  },
  subline: {
    color: colors.muted,
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  scoreBox: {
    marginTop: 20,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  boxLabel: {
    color: colors.faint,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginBottom: 8,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  sideCol: {
    flex: 1,
    alignItems: 'center',
  },
  sideName: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
    maxWidth: '100%',
  },
  scoreNumber: {
    fontWeight: '900',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  resultRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    borderRadius: 0,
  },
  resultRowWinner: {
    backgroundColor: colors.coralSoft,
  },
  resultRank: {
    width: 18,
    color: colors.muted,
    fontSize: 14,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  resultName: {
    flex: 1,
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '800',
  },
  resultValue: {
    fontSize: 19,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  resultUnit: {
    minWidth: 26,
    color: colors.faint,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  unit: {
    color: colors.faint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 1,
    textTransform: 'uppercase',
  },
  vsBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  vsText: {
    color: colors.faint,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  stakeBox: {
    marginTop: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stakeIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stakeLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  stakeValue: {
    color: colors.text,
    fontSize: 16.5,
    fontWeight: '800',
    marginTop: 2,
    lineHeight: 21,
  },
  stakeNote: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 2,
  },
  footer: {
    alignItems: 'center',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  challengeTitle: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '800',
    textAlign: 'center',
    maxWidth: '100%',
  },
  dateText: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 3,
  },
  madeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
  },
  madeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.coral,
  },
  madeText: {
    color: colors.faint,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
});
