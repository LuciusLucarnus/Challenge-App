import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { LivesPips } from '@/components/LivesPips';
import { LoseLifeSheet } from '@/components/LoseLifeSheet';
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  SectionLabel,
  TugBar,
  useTypeMeta,
} from '@/components/ui';
import { monthName } from '@/lib/date';
import {
  buildH2H,
  H2HMonth,
  h2hNameOf,
  h2hPlayers,
} from '@/lib/headToHead';
import { loc } from '@/lib/i18n';
import { escalationEnabled, escalationOutcome } from '@/lib/escalation';
import { livesDecided, livesEnabled, remainingLives } from '@/lib/lives';
import { ME } from '@/lib/players';
import { formatAmount, formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Lang } from '@/lib/types';

function testKey(key: string): string {
  return key === ME ? 'me' : key.replace(/^name:/, '').replace(/[^a-z0-9]+/gi, '-');
}

/**
 * Head-to-head: compares two players over all challenges they share.
 * Uses only the existing palette: player A in the "me" accent, player B in
 * the "rival" accent.
 */
export default function CompareScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const typeMeta = useTypeMeta();
  const { challenges, meName, lang } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const players = useMemo(() => h2hPlayers(challenges, meName), [challenges, meName]);
  const [pickedA, setPickedA] = useState<string>(ME);
  const [pickedB, setPickedB] = useState<string>('');
  const [loseFor, setLoseFor] = useState<string | null>(null);

  // Opponent with the most shared challenges with the local player.
  const defaultOpponent = useMemo(() => {
    let best = '';
    let bestCount = -1;
    for (const p of players) {
      if (p.key === ME) continue;
      const res = buildH2H(challenges, meName, ME, p.key);
      if (res.shared.length > bestCount) {
        bestCount = res.shared.length;
        best = p.key;
      }
    }
    return best;
  }, [players, challenges, meName]);

  const keyA = players.some((p) => p.key === pickedA) ? pickedA : ME;
  const wantedB = players.some((p) => p.key === pickedB) ? pickedB : '';
  const candidateB = wantedB || (keyA === ME ? defaultOpponent : ME);
  const keyB = candidateB !== keyA ? candidateB : '';
  const nameA = h2hNameOf(players, keyA, meName);
  const nameB = keyB ? h2hNameOf(players, keyB, meName) : '';

  const chooseA = (key: string) => {
    if (key === keyB) {
      setPickedA(keyB);
      setPickedB(keyA);
    } else {
      setPickedA(key);
    }
  };
  const chooseB = (key: string) => {
    if (key === keyA) {
      setPickedB(keyA);
      setPickedA(keyB);
    } else {
      setPickedB(key);
    }
  };

  const h2h = useMemo(
    () =>
      keyB
        ? buildH2H(challenges, meName, keyA, keyB)
        : {
            shared: [],
            aWins: 0,
            bWins: 0,
            ties: 0,
            aEntries: 0,
            bEntries: 0,
            aLongestStreak: 0,
            bLongestStreak: 0,
            aBestMonth: null,
            bBestMonth: null,
          },
    [challenges, meName, keyA, keyB],
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  const loseRow = loseFor ? h2h.shared.find((r) => r.challenge.id === loseFor) ?? null : null;

  const streakText = (n: number) => (n === 1 ? t('streakDayOne') : t('streakDays', { n }));
  const countText = (n: number) => (n === 1 ? t('weeklyEntryOne') : t('weeklyEntries', { n }));
  const monthText = (m: H2HMonth | null, langCode: Lang) =>
    m ? `${monthName(m.month, langCode)} ${m.year}` : '–';

  const leaderText =
    h2h.aWins > h2h.bWins
      ? t('h2hLeads', { name: nameA })
      : h2h.bWins > h2h.aWins
        ? t('h2hLeads', { name: nameB })
        : t('h2hTied');
  const winsLine = t('h2hWinsLine', { a: h2h.aWins, b: h2h.bWins });
  const diff = Math.abs(h2h.aWins - h2h.bWins);
  const diffText = diff === 1 ? t('h2hDiffOne') : t('h2hDiffMany', { n: diff });
  const decided = h2h.aWins + h2h.bWins;

  const entriesLine =
    h2h.aEntries === h2h.bEntries
      ? t('h2hEntriesTied')
      : h2h.aEntries > h2h.bEntries
        ? h2h.aEntries - h2h.bEntries === 1
          ? t('h2hEntriesMoreOne', { name: nameA })
          : t('h2hEntriesMoreMany', { name: nameA, n: h2h.aEntries - h2h.bEntries })
        : h2h.bEntries - h2h.aEntries === 1
          ? t('h2hEntriesMoreOne', { name: nameB })
          : t('h2hEntriesMoreMany', { name: nameB, n: h2h.bEntries - h2h.aEntries });

  const summaryLabel =
    h2h.shared.length === 0
      ? `${t('h2hNoSharedTitle')}. ${t('h2hNoSharedText', { a: nameA, b: nameB })}`
      : `${leaderText}. ${winsLine}. ${diffText}. ${t('h2hDirectDuel')}: ${entriesLine}`;
  const leaderColor =
    h2h.aWins > h2h.bWins ? colors.me : h2h.bWins > h2h.aWins ? colors.rival : colors.text;
  const monthBetterA =
    h2h.aBestMonth && (!h2h.bBestMonth || h2h.aBestMonth.count > h2h.bBestMonth.count);
  const monthBetterB =
    h2h.bBestMonth && (!h2h.aBestMonth || h2h.bBestMonth.count > h2h.aBestMonth.count);

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: Math.max(insets.bottom, 16) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton
            icon="chevron-back"
            onPress={goBack}
            accessibilityLabel={t('back')}
            testID="compare-back"
          />
        </View>
        <Text style={styles.h1} testID="compare-title">
          {t('h2hTitle')}
        </Text>
        <Text style={styles.sub}>{t('h2hSub')}</Text>

        {players.length < 2 ? (
          <Card style={{ marginTop: 18 }}>
            <EmptyState
              icon="people-outline"
              title={t('h2hNoRivalsTitle')}
              text={t('h2hNoRivalsText')}
            >
              <Button
                label={t('newChallengeCta')}
                icon="add"
                onPress={() => router.push('/new')}
              />
            </EmptyState>
          </Card>
        ) : (
          <>
            <Card style={styles.pickerCard} testID="h2h-picker">
              <Text style={styles.pickerLabel}>{t('h2hPlayerA')}</Text>
              <View style={styles.chips}>
                {players.map((p) => (
                  <Chip
                    key={p.key}
                    label={p.name}
                    selected={p.key === keyA}
                    selectedTone="me"
                    onPress={() => chooseA(p.key)}
                    testID={`h2h-a-${testKey(p.key)}`}
                  />
                ))}
              </View>
              <Text style={[styles.pickerLabel, { marginTop: 12 }]}>{t('h2hPlayerB')}</Text>
              <View style={styles.chips}>
                {players.map((p) => (
                  <Chip
                    key={p.key}
                    label={p.name}
                    selected={p.key === keyB}
                    selectedTone="rival"
                    onPress={() => chooseB(p.key)}
                    testID={`h2h-b-${testKey(p.key)}`}
                  />
                ))}
              </View>
            </Card>

            <Card
              style={styles.summaryCard}
              testID="h2h-summary"
              accessibilityLabel={summaryLabel}
            >
              <View style={styles.versusRow}>
                <View style={styles.playerCol}>
                  <Avatar name={nameA} side="me" size={44} />
                  <Text style={styles.playerName}>{nameA}</Text>
                </View>
                <View style={styles.vsBadge}>
                  <Text style={styles.vsText}>{t('vs')}</Text>
                </View>
                <View style={styles.playerCol}>
                  <Avatar name={nameB || '?'} side="rival" size={44} />
                  <Text style={styles.playerName}>{nameB}</Text>
                </View>
              </View>

              {h2h.shared.length === 0 ? (
                <View style={styles.noShared} testID="h2h-no-shared">
                  <Text style={styles.leadTitle}>{t('h2hNoSharedTitle')}</Text>
                  <Text style={styles.leadSub}>
                    {t('h2hNoSharedText', { a: nameA, b: nameB })}
                  </Text>
                </View>
              ) : (
                <View style={styles.leadBox}>
                  <Text
                    style={[styles.leadTitle, { color: leaderColor }]}
                    testID="h2h-leader"
                  >
                    {leaderText}
                  </Text>
                  <Text style={styles.leadSub} testID="h2h-wins-line">
                    {winsLine}
                  </Text>
                  {decided > 0 ? (
                    <View style={styles.winsBar}>
                      <TugBar meShare={h2h.aWins / decided} height={10} />
                    </View>
                  ) : null}
                  <Text style={styles.diffLine} testID="h2h-diff-line">
                    {diffText}
                  </Text>
                </View>
              )}
            </Card>

            {h2h.shared.length > 0 ? (
              <>
                <SectionLabel style={styles.section}>{t('h2hStatsSection')}</SectionLabel>
                <Card style={styles.statsCard}>
                  {/* Direct duel: who has more entries */}
                  <View style={styles.statBlock} testID="h2h-entries">
                    <View style={styles.statHead}>
                      <Ionicons name="swap-horizontal" size={15} color={colors.muted} />
                      <Text style={styles.statLabel}>{t('h2hDirectDuel')}</Text>
                    </View>
                    <View style={styles.duelCols}>
                      <View style={styles.duelCol}>
                        <Text
                          style={[
                            styles.duelValue,
                            h2h.aEntries > h2h.bEntries && { color: colors.me },
                          ]}
                        >
                          {h2h.aEntries}
                        </Text>
                        <Text style={styles.duelSub}>{nameA}</Text>
                      </View>
                      <View style={styles.duelCol}>
                        <Text
                          style={[
                            styles.duelValue,
                            h2h.bEntries > h2h.aEntries && { color: colors.rival },
                          ]}
                        >
                          {h2h.bEntries}
                        </Text>
                        <Text style={styles.duelSub}>{nameB}</Text>
                      </View>
                    </View>
                    {h2h.aEntries + h2h.bEntries > 0 ? (
                      <TugBar
                        meShare={h2h.aEntries / (h2h.aEntries + h2h.bEntries)}
                        height={8}
                      />
                    ) : null}
                    <Text style={styles.statFoot} testID="h2h-entries-line">
                      {entriesLine}
                    </Text>
                  </View>

                  <View style={styles.rule} />

                  {/* Longest streak */}
                  <View style={styles.statBlock} testID="h2h-streak">
                    <View style={styles.statHead}>
                      <Ionicons name="flame-outline" size={15} color={colors.muted} />
                      <Text style={styles.statLabel}>{t('yearLongestStreak')}</Text>
                    </View>
                    <View style={styles.duelCols}>
                      <View style={styles.duelCol}>
                        <Text
                          style={[
                            styles.duelValue,
                            h2h.aLongestStreak > h2h.bLongestStreak && { color: colors.me },
                          ]}
                        >
                          {streakText(h2h.aLongestStreak)}
                        </Text>
                        <Text style={styles.duelSub}>{nameA}</Text>
                      </View>
                      <View style={styles.duelCol}>
                        <Text
                          style={[
                            styles.duelValue,
                            h2h.bLongestStreak > h2h.aLongestStreak && { color: colors.rival },
                          ]}
                        >
                          {streakText(h2h.bLongestStreak)}
                        </Text>
                        <Text style={styles.duelSub}>{nameB}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.rule} />

                  {/* Best month */}
                  <View style={styles.statBlock} testID="h2h-month">
                    <View style={styles.statHead}>
                      <Ionicons name="calendar-outline" size={15} color={colors.muted} />
                      <Text style={styles.statLabel}>{t('yearBestMonth')}</Text>
                    </View>
                    <View style={styles.duelCols}>
                      <View style={styles.duelCol}>
                        <Text style={[styles.duelValue, monthBetterA && { color: colors.me }]}>
                          {monthText(h2h.aBestMonth, lang)}
                        </Text>
                        <Text style={styles.duelSub}>
                          {h2h.aBestMonth
                            ? `${countText(h2h.aBestMonth.count)} · ${nameA}`
                            : nameA}
                        </Text>
                      </View>
                      <View style={styles.duelCol}>
                        <Text style={[styles.duelValue, monthBetterB && { color: colors.rival }]}>
                          {monthText(h2h.bBestMonth, lang)}
                        </Text>
                        <Text style={styles.duelSub}>
                          {h2h.bBestMonth
                            ? `${countText(h2h.bBestMonth.count)} · ${nameB}`
                            : nameB}
                        </Text>
                      </View>
                    </View>
                  </View>
                </Card>

                <SectionLabel style={styles.section}>
                  {`${t('h2hSharedSection')} · ${h2h.shared.length}`}
                </SectionLabel>
                <Card style={styles.listCard}>
                  {h2h.shared.map((row, i) => {
                    const c = row.challenge;
                    const meta = typeMeta[c.type];
                    const title = loc(c.title, lang);
                    const kind = c.tracking;
                    const taskTotal = c.tasks.length;
                    const escOutcome = escalationEnabled(c) ? escalationOutcome(c) : null;
                    const daysText = (n: number) => `${formatNumber(n, lang)} ${t('escDaysUnit')}`;
                    const aText = escOutcome
                      ? daysText(row.aValue)
                      : kind === 'checklist'
                        ? `${formatNumber(row.aValue, lang)}/${taskTotal}`
                        : formatAmount(c, row.aValue, lang);
                    const bText = escOutcome
                      ? daysText(row.bValue)
                      : kind === 'checklist'
                        ? `${formatNumber(row.bValue, lang)}/${taskTotal}`
                        : formatAmount(c, row.bValue, lang);
                    const gapText = escOutcome
                      ? daysText(row.gap)
                      : kind === 'checklist'
                        ? `${formatNumber(row.gap, lang)} ${row.gap === 1 ? t('taskOne') : t('tasksWord')}`
                        : formatAmount(c, row.gap, lang);
                    const outcome = livesDecided(c);
                    const livesOn = livesEnabled(c) && !!c.lives;
                    const livesTotal = c.lives?.start ?? 0;
                    const remA = livesOn ? remainingLives(c, row.aSide) : 0;
                    const remB = livesOn ? remainingLives(c, row.bSide) : 0;
                    const leadName = row.leader === 'a' ? nameA : row.leader === 'b' ? nameB : null;
                    // Escalation: the first to miss a day loses, the last one in wins.
                    const escSideName = (side: string) => (side === row.aSide ? nameA : nameB);
                    const escFirst = escOutcome?.firstOut.length
                      ? escOutcome.firstOut.length === 1
                        ? t('escFirstOutOne', {
                            name: escSideName(escOutcome.firstOut[0]),
                            day: escOutcome.firstOutDayNumber ?? 0,
                          })
                        : t('escFirstOutMany', {
                            names: escOutcome.firstOut.map(escSideName).join(', '),
                            day: escOutcome.firstOutDayNumber ?? 0,
                          })
                      : null;
                    const rowLead = escOutcome
                      ? (escFirst ?? (leadName ? `${leadName} +${gapText}` : t('h2hTied')))
                      : outcome.decided
                        ? outcome.winner
                          ? t('wonByRival', {
                              name: outcome.winner === row.aSide ? nameA : nameB,
                            })
                          : t('livesLostTag')
                        : leadName
                          ? `${leadName} +${gapText}`
                          : t('h2hTied');
                    const scoresLine =
                      kind === 'best'
                        ? `${t('trackingBest')}: ${nameA} ${aText} · ${nameB} ${bText}`
                        : `${nameA} ${aText} · ${nameB} ${bText}`;
                    const leadColor = outcome.decided
                      ? outcome.winner === row.aSide
                        ? colors.me
                        : outcome.winner === row.bSide
                          ? colors.rival
                          : colors.muted
                      : escOutcome?.winner
                        ? escOutcome.winner === row.aSide
                          ? colors.me
                          : colors.rival
                        : row.leader === 'a'
                          ? colors.me
                          : row.leader === 'b'
                            ? colors.rival
                            : colors.muted;
                    const livesA11y = livesOn
                      ? ` · ${t('livesSection')}: ${nameA} ${t('livesRemaining', {
                          n: remA,
                          total: livesTotal,
                        })}, ${nameB} ${t('livesRemaining', {
                          n: remB,
                          total: livesTotal,
                        })}`
                      : '';
                    return (
                      <View
                        key={c.id}
                        style={i < h2h.shared.length - 1 && styles.sharedRowBorder}
                      >
                        <Pressable
                          onPress={() =>
                            router.push({ pathname: '/challenge/[id]', params: { id: c.id } })
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`${title}. ${scoresLine} – ${rowLead}${livesA11y}`}
                          testID={`h2h-row-${c.id}`}
                          style={({ pressed }) => [styles.sharedRow, pressed && { opacity: 0.7 }]}
                        >
                        <View style={[styles.typeIcon, { backgroundColor: meta.soft }]}>
                          <Ionicons name={meta.icon} size={17} color={meta.color} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.sharedTitle}>{title}</Text>
                          <Text style={styles.sharedScores}>{scoresLine}</Text>
                        </View>
                        <Text style={[styles.sharedLead, { color: leadColor }]}>{rowLead}</Text>
                        </Pressable>
                        {livesOn ? (
                          <View style={styles.livesBox} testID={`h2h-lives-${c.id}`}>
                            <View style={styles.livesLine}>
                              <Text style={styles.livesName}>{nameA}</Text>
                              <LivesPips
                                total={livesTotal}
                                remaining={remA}
                                tone="me"
                                size={13}
                              />
                              <Text
                                style={[styles.livesCount, remA === 0 && { color: colors.danger }]}
                              >
                                {remA === 0 ? t('livesLostTag') : `${remA}/${livesTotal}`}
                              </Text>
                            </View>
                            <View style={styles.livesLine}>
                              <Text style={styles.livesName}>{nameB}</Text>
                              <LivesPips
                                total={livesTotal}
                                remaining={remB}
                                tone="rival"
                                size={13}
                              />
                              <Text
                                style={[styles.livesCount, remB === 0 && { color: colors.danger }]}
                              >
                                {remB === 0 ? t('livesLostTag') : `${remB}/${livesTotal}`}
                              </Text>
                            </View>
                            {!outcome.decided && c.status === 'active' ? (
                              <Button
                                label={t('loseLife')}
                                icon="heart-dislike-outline"
                                variant="danger"
                                small
                                onPress={() => setLoseFor(c.id)}
                                style={styles.livesBtn}
                                testID={`h2h-lose-${c.id}`}
                              />
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </Card>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <LoseLifeSheet
        challenge={loseRow?.challenge ?? null}
        visible={!!loseRow}
        sides={loseRow ? [loseRow.aSide, loseRow.bSide] : undefined}
        onClose={() => setLoseFor(null)}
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
      marginLeft: -8,
    },
    h1: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.5,
      marginTop: 8,
    },
    sub: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '500',
      marginTop: 4,
    },
    pickerCard: {
      marginTop: 16,
      padding: 16,
    },
    pickerLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      marginBottom: 8,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    summaryCard: {
      marginTop: 12,
      padding: 18,
    },
    versusRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    playerCol: {
      flex: 1,
      alignItems: 'center',
      gap: 7,
    },
    playerName: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
      textAlign: 'center',
    },
    vsBadge: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 5,
    },
    vsText: {
      color: colors.faint,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.5,
    },
    leadBox: {
      alignItems: 'center',
      marginTop: 16,
    },
    leadTitle: {
      color: colors.text,
      fontSize: 23,
      fontWeight: '900',
      letterSpacing: -0.3,
      textAlign: 'center',
    },
    leadSub: {
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '600',
      lineHeight: 19,
      textAlign: 'center',
      marginTop: 4,
    },
    winsBar: {
      alignSelf: 'stretch',
      marginTop: 12,
    },
    diffLine: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '800',
      textAlign: 'center',
      marginTop: 8,
    },
    noShared: {
      alignItems: 'center',
      marginTop: 18,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    section: {
      marginTop: 22,
      marginBottom: 10,
    },
    statsCard: {
      paddingVertical: 4,
      paddingHorizontal: 16,
    },
    statBlock: {
      paddingVertical: 14,
    },
    statHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 8,
    },
    statLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      flexShrink: 1,
    },
    duelCols: {
      flexDirection: 'row',
      gap: 10,
    },
    duelCol: {
      flex: 1,
      minWidth: 0,
    },
    duelValue: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '900',
      letterSpacing: -0.2,
      fontVariant: ['tabular-nums'],
      lineHeight: 26,
    },
    duelSub: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
      lineHeight: 17,
      marginTop: 2,
    },
    statFoot: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 8,
    },
    rule: {
      height: 1,
      backgroundColor: colors.border,
    },
    listCard: {
      paddingVertical: 2,
      paddingHorizontal: 0,
      overflow: 'hidden',
    },
    sharedRow: {
      minHeight: 58,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    sharedRowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    livesBox: {
      paddingHorizontal: 14,
      paddingBottom: 12,
      gap: 6,
    },
    livesLine: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    livesName: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '800',
      flexShrink: 1,
    },
    livesCount: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    livesBtn: {
      alignSelf: 'flex-start',
      marginTop: 2,
    },
    typeIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sharedTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 19,
    },
    sharedScores: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '500',
      lineHeight: 17,
      marginTop: 2,
    },
    sharedLead: {
      maxWidth: '44%',
      flexShrink: 1,
      fontSize: 12.5,
      fontWeight: '800',
      lineHeight: 17,
      textAlign: 'right',
    },
  });
