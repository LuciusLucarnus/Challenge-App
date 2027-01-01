import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, SectionLabel, useTypeMeta } from '@/components/ui';
import { archivedChallenges } from '@/lib/archive';
import { dayKey, formatFullDate, todayKey } from '@/lib/date';
import {
  escalationEnabled,
  escalationOutcome,
  escalationRanking,
  escalationStreak,
} from '@/lib/escalation';
import { countdownLabel, loc } from '@/lib/i18n';
import { livesDecided, livesEnabled, remainingLives } from '@/lib/lives';
import { isGroupChallenge, isSoloChallenge, ME, playerName } from '@/lib/players';
import { computeStanding, streakOf } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, ChallengeType } from '@/lib/types';

function TypeIcon({ type }: { type: ChallengeType }) {
  const typeMeta = useTypeMeta();
  const meta = typeMeta[type];
  return (
    <View
      style={{
        width: 46,
        height: 46,
        borderRadius: radius.md,
        backgroundColor: meta.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={meta.icon} size={22} color={meta.color} />
    </View>
  );
}

export default function ChallengesScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { challenges, lang } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const active = challenges.filter((c) => c.status === 'active');
  const archived = archivedChallenges(challenges);
  const finished = challenges
    .filter((c) => c.status === 'finished' && !c.archivedAt)
    .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''));

  const open = (id: string) =>
    router.push({ pathname: '/challenge/[id]', params: { id } });

  // Small lives badge for the overview: remaining lives of the local player.
  const livesPill = (c: Challenge) => {
    if (!livesEnabled(c) || !c.lives) return null;
    const remaining = remainingLives(c, ME);
    const total = c.lives.start;
    const lost = remaining <= 0;
    return (
      <View
        style={[
          styles.livesPill,
          lost && { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
        ]}
        testID={`challenge-lives-${c.id}`}
      >
        <Ionicons name="heart" size={12} color={lost ? colors.danger : colors.me} />
        <Text style={[styles.livesPillText, lost && { color: colors.danger }]}>
          {`${remaining}/${total}`}
        </Text>
      </View>
    );
  };
  const livesNote = (c: Challenge) => {
    if (!livesEnabled(c) || !c.lives) return '';
    return `, ${t('livesSection')}: ${t('livesRemaining', {
      n: remainingLives(c, ME),
      total: c.lives.start,
    })}`;
  };

  const activeCard = (c: Challenge) => {
    const streak = escalationEnabled(c) ? escalationStreak(c, ME) : streakOf(c, ME);
    const streakLabel =
      streak === 1 ? t('streakDayOne') : t('streakDays', { n: streak });
    // Escalation ranks by days reached, not by raw amounts.
    const ranking = escalationEnabled(c) ? escalationRanking(c, todayKey()) : computeStanding(c).ranking;
    const subline = isSoloChallenge(c)
      ? countdownLabel(c, t)
      : isGroupChallenge(c)
        ? `${t('groupRankLine', {
            rank: ranking.find((r) => r.id === ME)?.rank ?? 1,
            total: ranking.length,
          })} · ${countdownLabel(c, t)}`
        : `${t('vsName', { name: c.rivalName })} · ${countdownLabel(c, t)}`;
    return (
      <Card
        key={c.id}
        onPress={() => open(c.id)}
        accessibilityLabel={`${loc(c.title, lang)}, ${subline}${livesNote(c)}`}
        style={styles.itemCard}
        testID={`challenge-card-${c.id}`}
      >
        <TypeIcon type={c.type} />
        <View style={{ flex: 1 }}>
          <Text style={styles.itemTitle}>
            {loc(c.title, lang)}
          </Text>
          <Text style={styles.itemSub}>
            {subline}
          </Text>
        </View>
        {livesPill(c)}
        {streak > 0 ? (
          <View
            style={styles.streakBadge}
            accessibilityLabel={`${t('streak')}: ${streakLabel}`}
            testID={`streak-${c.id}`}
          >
            <Ionicons name="flame" size={12} color={colors.gold} />
            <Text style={styles.streakNum}>{streak}</Text>
          </View>
        ) : null}
        <Ionicons name="chevron-forward" size={17} color={colors.faint} />
      </Card>
    );
  };

  const finishedCard = (c: Challenge) => {
    const esc = escalationEnabled(c) ? escalationOutcome(c) : null;
    const leader = esc ? esc.winner : livesDecided(c).winner ?? computeStanding(c).leader;
    const resultText = esc?.solo
      ? esc.failed
        ? t('escLostTitle')
        : t('escSoloWonTitle')
      : leader === ME
        ? t('wonByYou')
        : leader
          ? t('wonByRival', { name: playerName(c, leader, '') })
          : t('drawShort');
    const resultColor = esc?.solo
      ? esc.failed
        ? colors.danger
        : colors.me
      : leader === 'me'
        ? colors.me
        : leader === 'rival'
          ? colors.rival
          : colors.muted;
    return (
      <Card
        key={c.id}
        onPress={() => open(c.id)}
        accessibilityLabel={`${loc(c.title, lang)}, ${t('endedOn', {
          date: formatFullDate(
            c.finishedAt ? dayKey(new Date(c.finishedAt)) : c.endDate,
            lang,
          ),
        })}, ${resultText}`}
        style={styles.itemCard}
      >
        <TypeIcon type={c.type} />
        <View style={{ flex: 1 }}>
          <Text style={styles.itemTitle}>
            {loc(c.title, lang)}
          </Text>
          <Text style={styles.itemSub}>
            {t('endedOn', {
              date: formatFullDate(
                c.finishedAt ? dayKey(new Date(c.finishedAt)) : c.endDate,
                lang,
              ),
            })}
            {' · '}
            <Text style={{ color: resultColor, fontWeight: '800' }}>{resultText}</Text>
          </Text>
        </View>
        {livesPill(c)}
        <Ionicons name="chevron-forward" size={17} color={colors.faint} />
      </Card>
    );
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingTop: insets.top + 14,
        paddingHorizontal: 20,
        paddingBottom: 36,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h1}>{t('challengesTitle')}</Text>
          <Text style={styles.sub}>
            {t('challengesSub', { active: active.length, finished: finished.length })}
          </Text>
        </View>
        <Button
          label={t('newShort')}
          icon="add"
          small
          onPress={() => router.push('/new')}
        />
      </View>

      {active.length > 0 ? (
        <>
          <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
            {t('sectionActive')}
          </SectionLabel>
          <View style={{ gap: 10 }}>{active.map(activeCard)}</View>
        </>
      ) : null}

      {finished.length > 0 ? (
        <>
          <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
            {t('sectionFinished')}
          </SectionLabel>
          <View style={{ gap: 10 }}>{finished.map(finishedCard)}</View>
        </>
      ) : null}

      <Card
        onPress={() => router.push('/archive')}
        accessibilityLabel={`${t('archiveTitle')}, ${
          archived.length === 1
            ? t('archiveCountOne')
            : t('archiveCount', { n: archived.length })
        }`}
        testID="open-archive"
        style={styles.joinCard}
      >
        <View style={[styles.newIcon, { backgroundColor: colors.customSoft }]}>
          <Ionicons name="archive-outline" size={19} color={colors.custom} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.newText}>{t('archiveTitle')}</Text>
          <Text style={styles.itemSub}>
            {archived.length === 1
              ? t('archiveCountOne')
              : t('archiveCount', { n: archived.length })}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.faint} />
      </Card>

      <Card
        onPress={() => router.push('/join')}
        accessibilityLabel={`${t('joinTitle')}, ${t('joinCardSub')}`}
        testID="open-join"
        style={styles.joinCard}
      >
        <View style={[styles.newIcon, { backgroundColor: colors.rivalSoft }]}>
          <Ionicons name="key-outline" size={19} color={colors.rival} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.newText}>{t('joinTitle')}</Text>
          <Text style={styles.itemSub}>
            {t('joinCardSub')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.faint} />
      </Card>

      <Card
        onPress={() => router.push('/new')}
        accessibilityLabel={t('newChallengeCta')}
        testID="open-new"
        style={styles.newCard}
      >
        <View style={styles.newIcon}>
          <Ionicons name="add" size={22} color={colors.me} />
        </View>
        <Text style={styles.newText}>{t('newChallengeCta')}</Text>
      </Card>
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  h1: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  sub: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '500',
    marginTop: 4,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  itemSub: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 3,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  streakNum: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  livesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.meSoft,
    borderWidth: 1,
    borderColor: colors.meBorder,
  },
  livesPillText: {
    color: colors.me,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  joinCard: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
  },
  newCard: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: 'transparent',
    paddingVertical: 18,
  },
  newIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.meSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newText: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '800',
  },
});
