import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LoseLifeSheet } from '@/components/LoseLifeSheet';
import { LivesPips } from '@/components/LivesPips';
import { Text } from '@/components/text';
import { Avatar, Button, Card, SectionLabel } from '@/components/ui';
import { dayKey, formatDay, formatTime } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { isSideLost, livesDecided, remainingLives } from '@/lib/lives';
import { ME, participantIds, playerLabel, playerName } from '@/lib/players';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

/**
 * Life tracking on the detail page: a heart row per participant, the
 * "Lose a life" button and the history of lost lives with time and trigger.
 */
export function LivesCard({
  challenge,
  readOnly = false,
  disabled = false,
}: {
  challenge: Challenge;
  /** Hides the button (finished challenges). */
  readOnly?: boolean;
  /** Keeps the button visible but disabled (expired or already lost). */
  disabled?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { meName, lang } = useStore();
  const t = useT();
  const [open, setOpen] = useState(false);
  const lives = challenge.lives;
  if (!lives) return null;

  const ids = participantIds(challenge);
  const outcome = livesDecided(challenge);
  const losses = [...(challenge.lifeLosses ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  const nameOf = (side: string) => (side === ME ? meName : playerName(challenge, side, meName));
  const lostText = outcome.decided
    ? outcome.lost.includes(ME)
      ? t('livesLostYou')
      : t('livesLostRival', { name: outcome.lost.map(nameOf).join(', ') })
    : '';
  const winnerText =
    outcome.decided && outcome.winner
      ? outcome.winner === ME
        ? t('livesWinnerYou')
        : t('livesWinnerRival', { name: nameOf(outcome.winner) })
      : '';

  return (
    <Card style={styles.card} testID="lives-card">
      <View style={styles.head}>
        <Ionicons name="heart-outline" size={18} color={colors.me} />
        <Text style={styles.title}>{t('livesSection')}</Text>
      </View>

      {outcome.decided ? (
        <View style={styles.lostBox} testID="lives-lost-banner">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.lostTitle}>{t('livesLostTitle')}</Text>
            <Text style={styles.lostText}>
              {`${lostText}.${winnerText ? ` ${winnerText}.` : ''}`}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 10 }}>
        {ids.map((side, idx) => {
          const remaining = remainingLives(challenge, side);
          const displayName = side === ME ? t('you') : nameOf(side);
          const lost = isSideLost(challenge, side);
          return (
            <View
              key={side}
              style={[styles.person, idx < ids.length - 1 && styles.personBorder]}
              testID={`lives-person-${side}`}
              accessible
              accessibilityLabel={`${displayName}: ${t('livesRemaining', {
                n: remaining,
                total: lives.start,
              })}`}
            >
              <View style={styles.personHead}>
                <Avatar name={side === ME ? meName : nameOf(side)} side={side} size={28} />
                <Text style={styles.personName}>{displayName}</Text>
                <Text style={[styles.personCount, lost && { color: colors.danger }]}>
                  {lost
                    ? t('livesLostTag')
                    : t('livesRemaining', { n: remaining, total: lives.start })}
                </Text>
              </View>
              <View style={styles.pipsWrap}>
                <LivesPips
                  total={lives.start}
                  remaining={remaining}
                  tone={side === ME ? 'me' : 'rival'}
                  size={20}
                  testID={`lives-pips-${side}`}
                />
              </View>
            </View>
          );
        })}
      </View>

      {!readOnly ? (
        <Button
          label={t('loseLife')}
          icon="heart-dislike-outline"
          variant="danger"
          onPress={() => setOpen(true)}
          disabled={disabled || outcome.decided}
          style={{ marginTop: 12 }}
          testID="lose-life"
        />
      ) : null}

      <View style={styles.history}>
        <SectionLabel>{t('livesHistory')}</SectionLabel>
        {losses.length === 0 ? (
          <Text style={styles.empty}>{t('livesHistoryEmpty')}</Text>
        ) : (
          losses.map((loss, idx) => {
            const who = playerLabel(challenge, loss.side, meName, t('you'));
            const day = dayKey(new Date(loss.at));
            return (
              <View
                key={loss.id}
                style={[styles.lossRow, idx < losses.length - 1 && styles.lossBorder]}
                testID={`life-loss-${loss.id}`}
              >
                <Ionicons name="heart-dislike" size={14} color={colors.danger} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.lossTrigger}>{loc(loss.trigger, lang)}</Text>
                  <Text style={styles.lossMeta}>
                    {`${who} · ${formatDay(day, lang)} · ${formatTime(loss.at)}`}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      <LoseLifeSheet challenge={challenge} visible={open} onClose={() => setOpen(false)} sides={ids} />
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 14,
      padding: 16,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
    },
    lostBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    lostTitle: {
      color: colors.danger,
      fontSize: 15,
      fontWeight: '900',
    },
    lostText: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '600',
      lineHeight: 19,
      marginTop: 2,
    },
    person: {
      paddingVertical: 10,
    },
    personBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    personHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
    },
    personName: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
    },
    personCount: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '800',
      textAlign: 'right',
      flexShrink: 1,
    },
    pipsWrap: {
      marginTop: 7,
      paddingLeft: 37,
    },
    history: {
      marginTop: 12,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    empty: {
      color: colors.faint,
      fontSize: 13,
      fontWeight: '600',
      marginTop: 8,
    },
    lossRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      paddingVertical: 9,
    },
    lossBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    lossTrigger: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 19,
    },
    lossMeta: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 2,
      lineHeight: 17,
    },
  });
