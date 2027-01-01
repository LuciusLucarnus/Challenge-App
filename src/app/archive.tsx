import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  useTypeMeta,
} from '@/components/ui';
import { archiveSummary, archivedChallenges } from '@/lib/archive';
import { dayKey, formatFullDate } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { escalationEnabled, escalationOutcome } from '@/lib/escalation';
import { livesDecided } from '@/lib/lives';
import { isGroupChallenge, ME, playerName } from '@/lib/players';
import { computeStanding } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

/**
 * Archive: finished challenges with their final stats (days, lives, record).
 * Restoring brings a challenge back to the finished list; active challenges
 * are never touched.
 */
export default function ArchiveScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const typeMeta = useTypeMeta();
  const { challenges, lang, restoreChallenge } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const items = archivedChallenges(challenges);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/challenges');
  };

  const escOutcomeOf = (c: Challenge) => (escalationEnabled(c) ? escalationOutcome(c) : null);
  const leaderOf = (c: Challenge) => {
    const esc = escOutcomeOf(c);
    return esc ? esc.winner : livesDecided(c).winner ?? computeStanding(c).leader;
  };
  const resultText = (c: Challenge) => {
    const esc = escOutcomeOf(c);
    if (esc?.solo) return esc.failed ? t('escLostTitle') : t('escSoloWonTitle');
    const leader = leaderOf(c);
    if (leader === ME) return t('wonByYou');
    if (leader) return t('wonByRival', { name: playerName(c, leader, '') });
    return t('drawShort');
  };

  const renderCard = (c: Challenge) => {
    const meta = typeMeta[c.type];
    const stats = archiveSummary(c);
    const result = resultText(c);
    const leader = leaderOf(c);
    const resultColor =
      leader === ME ? colors.me : leader && !isGroupChallenge(c) ? colors.rival : colors.muted;
    const recordText =
      stats.record === 1 ? t('streakDayOne') : t('streakDays', { n: stats.record });
    const archivedDay = c.archivedAt ? dayKey(new Date(c.archivedAt)) : c.endDate;
    const cardLabel = `${loc(c.title, lang)}. ${result}. ${t('archiveDays')}: ${
      stats.days
    }. ${t('archiveLives')}: ${
      stats.livesOn
        ? t('livesRemaining', { n: stats.livesRemaining, total: stats.livesTotal })
        : '–'
    }. ${t('archiveRecord')}: ${recordText}.`;

    return (
      <Card key={c.id} style={styles.itemCard} testID={`archive-card-${c.id}`} accessibilityLabel={cardLabel}>
        <View style={styles.itemHead}>
          <View style={[styles.iconBox, { backgroundColor: meta.soft }]}>
            <Ionicons name={meta.icon} size={20} color={meta.color} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.itemTitle}>{loc(c.title, lang)}</Text>
            <Text style={[styles.itemResult, { color: resultColor }]} testID={`archive-result-${c.id}`}>
              {result}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat} testID={`archive-days-${c.id}`}>
            <Text style={styles.statLabel}>{t('archiveDays')}</Text>
            <Text style={styles.statValue} maxScale={1.25}>
              {stats.days}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat} testID={`archive-lives-${c.id}`}>
            <Text style={styles.statLabel}>{t('archiveLives')}</Text>
            <Text style={styles.statValue} maxScale={1.25}>
              {stats.livesOn ? `${stats.livesRemaining}/${stats.livesTotal}` : '–'}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat} testID={`archive-record-${c.id}`}>
            <Text style={styles.statLabel}>{t('archiveRecord')}</Text>
            <Text style={styles.statValue} maxScale={1.25}>
              {recordText}
            </Text>
          </View>
        </View>

        <Text style={styles.archivedOn}>
          {t('archiveArchivedOn', { date: formatFullDate(archivedDay, lang) })}
        </Text>

        <View style={styles.actions}>
          <Button
            label={t('archiveRestore')}
            icon="arrow-undo-outline"
            small
            onPress={() => restoreChallenge(c.id)}
            testID={`archive-restore-${c.id}`}
            style={{ flex: 1 }}
          />
          <Button
            label={t('archiveShowDetails')}
            icon="reader-outline"
            variant="secondary"
            small
            onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: c.id } })}
            testID={`archive-open-${c.id}`}
            style={{ flex: 1 }}
          />
        </View>
        <Button
          label={t('wrappedArchivedWrapped')}
          icon="sparkles-outline"
          variant="ghost"
          small
          onPress={() => router.push({ pathname: '/wrapped/[id]', params: { id: c.id } })}
          testID={`archive-wrapped-${c.id}`}
          style={{ marginTop: 6 }}
        />
      </Card>
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 10,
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
            testID="archive-back"
          />
        </View>
        <Text style={styles.h1}>{t('archiveTitle')}</Text>
        <Text style={styles.sub}>{t('archiveSub')}</Text>

        {items.length === 0 ? (
          <Card style={{ marginTop: 22 }} testID="archive-empty">
            <EmptyState
              icon="archive-outline"
              title={t('archiveEmptyTitle')}
              text={t('archiveEmptyText')}
            />
          </Card>
        ) : (
          <View style={{ gap: 12, marginTop: 18 }}>{items.map(renderCard)}</View>
        )}
      </ScrollView>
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
      marginBottom: 6,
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
      padding: 15,
    },
    itemHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    iconBox: {
      width: 42,
      height: 42,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemTitle: {
      color: colors.text,
      fontSize: 16.5,
      fontWeight: '800',
      lineHeight: 22,
    },
    itemResult: {
      fontSize: 13,
      fontWeight: '800',
      marginTop: 2,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      marginTop: 14,
      paddingVertical: 10,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stat: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: 4,
      gap: 3,
    },
    statDivider: {
      width: 1,
      backgroundColor: colors.border,
    },
    statLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      textAlign: 'center',
    },
    statValue: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
      textAlign: 'center',
    },
    archivedOn: {
      color: colors.faint,
      fontSize: 12,
      fontWeight: '600',
      marginTop: 10,
    },
    actions: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
  });
