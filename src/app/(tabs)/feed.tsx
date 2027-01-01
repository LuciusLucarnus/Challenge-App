import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Card,
  EmptyState,
  IoniconName,
  SectionLabel,
  TypeMeta,
  useTypeMeta,
} from '@/components/ui';
import { dayKey, feedDayLabel, formatDay, formatTime } from '@/lib/date';
import { clipDayNumber } from '@/lib/clips';
import { escalationEnabled, escalationOutcome } from '@/lib/escalation';
import { loc, Translate } from '@/lib/i18n';
import { livesDecided } from '@/lib/lives';
import { isGroupChallenge, isSoloChallenge, ME, opponentNames, playerName } from '@/lib/players';
import { computeStanding, formatAmount } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { entryValue, mediaOf, validTaskIds } from '@/lib/tracking';
import { Challenge, ChallengeType, Lang, Log, ReactionKey } from '@/lib/types';
import { wrappedAvailable } from '@/lib/wrapped';

const REACTIONS: { key: ReactionKey; emoji: string }[] = [
  { key: 'fire', emoji: '🔥' },
  { key: 'laugh', emoji: '😂' },
  { key: 'strong', emoji: '💪' },
];

interface FeedItem {
  key: string;
  at: string;
  day: string;
  challenge: Challenge;
  kind: 'created' | 'finished' | 'log';
  log?: Log;
}

interface FeedVisual {
  icon: IoniconName;
  color: string;
  soft: string;
  title: string;
  sub?: string;
}

function buildFeed(challenges: Challenge[]): FeedItem[] {
  const items: FeedItem[] = [];
  for (const c of challenges) {
    const createdDate = new Date(c.createdAt);
    items.push({
      key: `${c.id}-created`,
      at: c.createdAt,
      day: dayKey(createdDate),
      challenge: c,
      kind: 'created',
    });
    if (c.finishedAt) {
      items.push({
        key: `${c.id}-finished`,
        at: c.finishedAt,
        day: dayKey(new Date(c.finishedAt)),
        challenge: c,
        kind: 'finished',
      });
    }
    for (const l of c.logs) {
      items.push({
        key: `${c.id}-${l.id}`,
        at: l.at,
        day: l.day,
        challenge: c,
        kind: 'log',
        log: l,
      });
    }
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  return items;
}

function describe(
  item: FeedItem,
  t: Translate,
  lang: Lang,
  locText: (v: Challenge['title'] | undefined | null) => string,
  meName: string,
  typeMeta: Record<ChallengeType, TypeMeta>,
  colors: ThemeColors,
): FeedVisual {
  const c = item.challenge;
  const meta = typeMeta[c.type];
  const title = locText(c.title);

  if (item.kind === 'created') {
    return {
      icon: meta.icon,
      color: meta.color,
      soft: meta.soft,
      title: t('feedCreated', { title }),
      sub: isSoloChallenge(c)
        ? t('escSoloBadge')
        : isGroupChallenge(c)
          ? t('groupVsNames', { names: opponentNames(c).join(', ') })
          : t('vsName', { name: c.rivalName }),
    };
  }

  if (item.kind === 'finished') {
    const esc = escalationEnabled(c) ? escalationOutcome(c) : null;
    const leader = esc ? esc.winner : livesDecided(c).winner ?? computeStanding(c).leader;
    const sub = esc?.solo
      ? esc.failed
        ? t('escLostTitle')
        : t('escSoloWonTitle')
      : leader === ME
        ? t('feedWinYou')
        : leader
          ? t('feedWinRival', { name: playerName(c, leader, meName) })
          : t('drawShort');
    return {
      icon: 'trophy',
      color: colors.gold,
      soft: colors.goldSoft,
      title: t('feedFinished', { title }),
      sub,
    };
  }

  const log = item.log as Log;
  const isMe = log.side === ME;
  const name = playerName(c, log.side, meName);
  const inChallenge = t('feedIn', { title });
  const noteText = log.note ? locText(log.note) : '';

  if (log.clip) {
    const dayNum = clipDayNumber(c, log.day);
    return {
      icon: 'videocam',
      color: isMe ? colors.me : colors.rival,
      soft: isMe ? colors.meSoft : colors.rivalSoft,
      title: isMe
        ? t('feedClipYou', { day: dayNum })
        : t('feedClipRival', { name, day: dayNum }),
      sub: `${formatDay(log.day, lang)} · ${inChallenge}`,
    };
  }

  if (c.tracking === 'checklist') {
    const done = log.taskIds ? validTaskIds(c, log.taskIds).length : 0;
    const total = c.tasks.length;
    return {
      icon: meta.icon,
      color: isMe ? colors.me : colors.rival,
      soft: isMe ? colors.meSoft : colors.rivalSoft,
      title: isMe
        ? t('feedChecklistYou', { done, total })
        : t('feedChecklistRival', { name, done, total }),
      sub: inChallenge,
    };
  }

  if (c.type === 'points') {
    const amount = formatAmount(c, entryValue(c, log), lang);
    return {
      icon: 'flash',
      color: isMe ? colors.me : colors.rival,
      soft: isMe ? colors.meSoft : colors.rivalSoft,
      title: isMe ? t('feedPointsYou', { amount }) : t('feedPointsRival', { name, amount }),
      sub: inChallenge,
    };
  }

  const amount = formatAmount(c, entryValue(c, log), lang);

  if (c.type === 'penalty') {
    return {
      icon: meta.icon,
      color: colors.danger,
      soft: colors.dangerSoft,
      title: isMe ? t('feedPenaltyYou', { amount }) : t('feedPenaltyRival', { name, amount }),
      sub: noteText ? `${noteText} · ${inChallenge}` : inChallenge,
    };
  }

  return {
    icon: meta.icon,
    color: isMe ? colors.me : colors.rival,
    soft: isMe ? colors.meSoft : colors.rivalSoft,
    title: isMe ? t('feedValueYou', { amount }) : t('feedValueRival', { name, amount }),
    sub: noteText ? `${noteText} · ${inChallenge}` : inChallenge,
  };
}

export default function FeedScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const typeMeta = useTypeMeta();
  const { challenges, lang, meName, reactToLog } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locText = (v: Challenge['title'] | undefined | null) => loc(v, lang);

  const wrappedList = challenges.filter((c) => wrappedAvailable(c));
  const [wrappedAll, setWrappedAll] = useState(false);
  const wrappedShown = wrappedAll ? wrappedList : wrappedList.slice(0, 3);
  const items = buildFeed(challenges).slice(0, 80);
  const groups: { day: string; items: FeedItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.day === item.day) last.items.push(item);
    else groups.push({ day: item.day, items: [item] });
  }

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
      <Text style={styles.h1}>{t('feedTitle')}</Text>
      <Text style={styles.sub}>{t('feedSub')}</Text>

      {wrappedList.length > 0 ? (
        <>
          <SectionLabel style={{ marginTop: 22, marginBottom: 8 }}>
            {t('wrappedFeedTitle')}
          </SectionLabel>
          <Card style={styles.wrappedCard} testID="feed-wrapped-list">
            {wrappedShown.map((c, i) => (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/wrapped/[id]', params: { id: c.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${t('wrappedTitle')}: ${loc(c.title, lang)}`}
                testID={`feed-wrapped-${c.id}`}
                style={({ pressed }) => [
                  styles.wrappedRow,
                  i > 0 && styles.rowBorder,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View style={styles.wrappedIcon}>
                  <Ionicons name="sparkles-outline" size={17} color={colors.gold} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle}>{loc(c.title, lang)}</Text>
                  <Text style={styles.rowSub}>{t('wrappedEntryCta')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.faint} />
              </Pressable>
            ))}
            {wrappedList.length > 3 ? (
              <Pressable
                onPress={() => setWrappedAll((v) => !v)}
                accessibilityRole="button"
                testID="feed-wrapped-more"
                style={({ pressed }) => [
                  styles.wrappedRow,
                  styles.rowBorder,
                  { justifyContent: 'center' },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.wrappedMoreText}>
                  {wrappedAll
                    ? t('wrappedFeedLess')
                    : t('wrappedFeedMore', { n: wrappedList.length })}
                </Text>
              </Pressable>
            ) : null}
          </Card>
        </>
      ) : null}

      {groups.length === 0 ? (
        <Card style={{ marginTop: 22 }}>
          <EmptyState icon="pulse-outline" title={t('feedEmpty')} text={t('feedEmptyText')} />
        </Card>
      ) : (
        groups.map((group) => (
          <View key={group.day}>
            <Text style={styles.dayHeader}>{feedDayLabel(group.day, lang)}</Text>
            <Card style={styles.groupCard}>
              {group.items.map((item, idx) => {
                const v = describe(item, t, lang, locText, meName, typeMeta, colors);
                const media = item.kind === 'log' ? mediaOf(item.log) : undefined;
                const disputed =
                  item.kind === 'log' && item.log?.review?.status === 'disputed';
                const log = item.kind === 'log' ? item.log : undefined;
                return (
                  <View
                    key={item.key}
                    style={[
                      idx < group.items.length - 1 && styles.rowBorder,
                      disputed && styles.rowDisputed,
                    ]}
                  >
                    <Pressable
                      testID={`feed-item-${item.key}`}
                      onPress={() =>
                        router.push({
                          pathname: '/challenge/[id]',
                          params: { id: item.challenge.id },
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`${v.title}${v.sub ? `, ${v.sub}` : ''}${
                        disputed ? `, ${t('disputedTag')}` : ''
                      }, ${formatTime(item.at)}`}
                      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: v.soft }]}>
                        <Ionicons name={v.icon} size={17} color={v.color} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowTitle}>{v.title}</Text>
                        {v.sub ? (
                          <Text style={styles.rowSub}>
                            {v.sub}
                          </Text>
                        ) : null}
                        {disputed ? (
                          <View style={styles.disputedTag}>
                            <Ionicons name="alert-circle" size={12} color={colors.danger} />
                            <Text style={styles.disputedText}>{t('disputedTag')}</Text>
                          </View>
                        ) : null}
                      </View>
                      {media ? <MediaThumb media={media} size={44} round={10} /> : null}
                      <Text style={styles.rowTime}>{formatTime(item.at)}</Text>
                    </Pressable>
                    {log && !disputed ? (
                      <View style={styles.reactions}>
                        {REACTIONS.map(({ key, emoji }) => {
                          const count = log.reactions?.[key] ?? 0;
                          const active = count > 0;
                          return (
                            <Pressable
                              key={key}
                              onPress={() => reactToLog(item.challenge.id, log.id, key)}
                              accessibilityRole="button"
                              accessibilityLabel={t('reactWithCount', { emoji, count })}
                              aria-pressed={active}
                              accessibilityState={{ selected: active }}
                              testID={`reaction-${log.id}-${key}`}
                              style={({ pressed }) => [
                                styles.reactionChip,
                                active && styles.reactionChipActive,
                                pressed && { opacity: 0.7 },
                              ]}
                            >
                              <Text style={styles.reactionEmoji}>{emoji}</Text>
                              {count > 0 ? (
                                <Text
                                  testID={`reaction-count-${log.id}-${key}`}
                                  style={[
                                    styles.reactionCount,
                                    active && { color: colors.me },
                                  ]}
                                >
                                  {count}
                                </Text>
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Card>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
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
  dayHeader: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginTop: 22,
    marginBottom: 8,
  },
  groupCard: {
    paddingVertical: 2,
    paddingHorizontal: 0,
    borderRadius: 20,
    overflow: 'hidden',
  },
  wrappedCard: {
    paddingVertical: 2,
    paddingHorizontal: 0,
    borderRadius: 20,
    overflow: 'hidden',
  },
  wrappedRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  wrappedIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  wrappedMoreText: {
    color: colors.me,
    fontSize: 13.5,
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowDisputed: {
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.danger,
  },
  reactions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 14,
    paddingBottom: 12,
    marginTop: -4,
  },
  reactionChip: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  reactionChipActive: {
    backgroundColor: colors.meSoft,
    borderColor: colors.meBorder,
  },
  reactionEmoji: {
    fontSize: 16,
    lineHeight: 20,
  },
  reactionCount: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  disputedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  disputedText: {
    color: colors.danger,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  rowSub: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 17,
  },
  rowTime: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
