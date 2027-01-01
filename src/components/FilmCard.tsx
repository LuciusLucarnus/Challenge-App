import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Card } from '@/components/ui';
import { clipFilmEntries, clipFilmedCount, clipPlanDays } from '@/lib/clips';
import { ME } from '@/lib/players';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

/**
 * Entry to the year film: played clip count, progress and the play button.
 * Shown for every challenge with the daily clip switch, with or without
 * template. Missing days are skipped inside the film.
 */
export function FilmCard({ challenge, side = ME }: { challenge: Challenge; side?: Side }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const router = useRouter();
  if (challenge.dailyClip !== true) return null;

  const total = clipPlanDays(challenge);
  const entries = clipFilmEntries(challenge, side);
  const filmed = clipFilmedCount(challenge, side);
  const pct = total > 0 ? Math.min(100, (filmed / total) * 100) : 0;

  return (
    <Card style={styles.card} testID="film-card">
      <View style={styles.head}>
        <View style={styles.iconBox}>
          <Ionicons name="film-outline" size={19} color={colors.me} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{t('filmCardTitle')}</Text>
          <Text style={styles.meta} testID="film-card-meta">
            {t('clipFilmed', { n: filmed, total })}
          </Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
      {entries.length > 0 ? (
        <Button
          label={t('filmPlay')}
          icon="play"
          onPress={() =>
            router.push({ pathname: '/film/[id]', params: { id: challenge.id, side } })
          }
          testID="film-play"
          style={{ marginTop: 12 }}
        />
      ) : (
        <Text style={styles.empty}>{t('filmCardEmpty')}</Text>
      )}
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
    title: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '900',
    },
    meta: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surface2,
      overflow: 'hidden',
      marginTop: 12,
    },
    fill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.me,
    },
    empty: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '500',
      marginTop: 12,
    },
  });
