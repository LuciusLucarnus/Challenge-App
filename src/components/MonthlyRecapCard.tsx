import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Card, IconButton } from '@/components/ui';
import { buildMonthlyRecap, recapMonths } from '@/lib/monthlyRecap';
import { shareText } from '@/lib/shareText';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

type ShareNote = 'copied' | 'error' | null;

/**
 * Monthly review of one challenge: achieved days, lost and regained lives,
 * best streak, strongest and weakest tracker and a one-sentence summary.
 * The summary and stats can be shared as plain text.
 */
export function MonthlyRecapCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang, meName } = useStore();
  const t = useT();
  const { months, defaultKey } = useMemo(() => recapMonths(challenge), [challenge]);
  const [pickedKey, setPickedKey] = useState(defaultKey);
  const [note, setNote] = useState<ShareNote>(null);

  const activeKey = months.some((m) => m.key === pickedKey) ? pickedKey : defaultKey;
  const index = Math.max(
    0,
    months.findIndex((m) => m.key === activeKey),
  );
  const recap = useMemo(
    () => buildMonthlyRecap(challenge, activeKey, lang, meName, t),
    [challenge, activeKey, lang, meName, t],
  );
  const streakText =
    recap.bestStreak === 1 ? t('streakDayOne') : t('streakDays', { n: recap.bestStreak });

  const go = (delta: number) => {
    const next = months[index + delta];
    if (!next) return;
    setPickedKey(next.key);
    setNote(null);
  };

  const onShare = async () => {
    setNote(null);
    const outcome = await shareText(recap.shareText);
    if (!outcome.ok) {
      if (outcome.reason === 'error') setNote('error');
      return;
    }
    if (outcome.method === 'clipboard') setNote('copied');
  };

  return (
    <Card style={styles.card} testID="recap-card">
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Ionicons name="reader-outline" size={17} color={colors.me} />
          <Text style={styles.title}>{t('recapTitle')}</Text>
        </View>
      </View>

      <View style={styles.monthNav}>
        <IconButton
          icon="chevron-back"
          size={34}
          onPress={() => go(-1)}
          disabled={index <= 0}
          color={colors.text}
          bg="transparent"
          borderColor="transparent"
          accessibilityLabel={t('recapPrevMonth')}
          testID="recap-prev"
        />
        <Text style={styles.monthLabel} testID="recap-month">
          {recap.label}
        </Text>
        <IconButton
          icon="chevron-forward"
          size={34}
          onPress={() => go(1)}
          disabled={index >= months.length - 1}
          color={colors.text}
          bg="transparent"
          borderColor="transparent"
          accessibilityLabel={t('recapNextMonth')}
          testID="recap-next"
        />
      </View>

      <View style={styles.summaryBox}>
        <Text style={styles.summary} testID="recap-summary">
          {recap.summary}
        </Text>
      </View>

      <View style={styles.grid}>
        <View style={styles.tile} testID="recap-days" accessible accessibilityLabel={`${t('recapDaysLabel')}: ${recap.achievedDays}`}>
          <Text style={styles.tileLabel}>{t('recapDaysLabel')}</Text>
          <Text style={styles.tileValue} maxScale={1.25}>
            {recap.achievedDays}
          </Text>
        </View>
        <View style={styles.tile} testID="recap-streak" accessible accessibilityLabel={`${t('recapStreakLabel')}: ${streakText}`}>
          <Text style={styles.tileLabel}>{t('recapStreakLabel')}</Text>
          <Text style={styles.tileValue} maxScale={1.25}>
            {streakText}
          </Text>
        </View>
        {recap.livesOn ? (
          <>
            <View style={styles.tile} testID="recap-lives-lost" accessible accessibilityLabel={`${t('recapLivesLostLabel')}: ${recap.livesLost}`}>
              <Text style={styles.tileLabel}>{t('recapLivesLostLabel')}</Text>
              <Text style={styles.tileValue} maxScale={1.25}>
                {recap.livesLost}
              </Text>
            </View>
            <View style={styles.tile} testID="recap-lives-regained" accessible accessibilityLabel={`${t('recapLivesRegainedLabel')}: ${recap.livesRegained}`}>
              <Text style={styles.tileLabel}>{t('recapLivesRegainedLabel')}</Text>
              <Text style={styles.tileValue} maxScale={1.25}>
                {recap.livesRegained}
              </Text>
            </View>
          </>
        ) : null}
      </View>
      {recap.livesOn ? <Text style={styles.hint}>{t('recapLivesHint')}</Text> : null}

      <View style={styles.trackers}>
        <View style={styles.trackerRow}>
          <View style={styles.trackerLabelRow}>
            <Ionicons name="trending-up-outline" size={14} color={colors.me} />
            <Text style={styles.trackerLabel}>{t('recapStrongLabel')}</Text>
          </View>
          <Text style={styles.trackerValue} testID="recap-strong">
            {recap.strong ? recap.strong.text : '–'}
          </Text>
        </View>
        <View style={styles.trackerDivider} />
        <View style={styles.trackerRow}>
          <View style={styles.trackerLabelRow}>
            <Ionicons name="trending-down-outline" size={14} color={colors.rival} />
            <Text style={styles.trackerLabel}>{t('recapWeakLabel')}</Text>
          </View>
          <Text style={styles.trackerValue} testID="recap-weak">
            {recap.weak ? recap.weak.text : '–'}
          </Text>
        </View>
      </View>

      <Button
        label={t('recapShare')}
        icon="share-outline"
        variant="secondary"
        onPress={onShare}
        testID="recap-share"
        style={{ marginTop: 14 }}
      />
      {note === 'copied' ? (
        <Text style={styles.noteOk} testID="recap-share-note">
          {t('recapShareCopied')}
        </Text>
      ) : null}
      {note === 'error' ? (
        <Text style={styles.noteErr} testID="recap-share-note">
          {t('recapShareError')}
        </Text>
      ) : null}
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
      justifyContent: 'space-between',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flexShrink: 1,
    },
    title: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
    },
    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
      marginHorizontal: -8,
    },
    monthLabel: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
      textAlign: 'center',
    },
    summaryBox: {
      marginTop: 8,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
    },
    summary: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
      lineHeight: 20,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 64,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'space-between',
      gap: 4,
    },
    tileLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      lineHeight: 15,
    },
    tileValue: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
      lineHeight: 22,
    },
    hint: {
      color: colors.faint,
      fontSize: 11.5,
      fontWeight: '500',
      lineHeight: 16,
      marginTop: 8,
    },
    trackers: {
      marginTop: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
    },
    trackerRow: {
      paddingVertical: 10,
      gap: 3,
    },
    trackerLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    trackerLabel: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
    },
    trackerValue: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 20,
    },
    trackerDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    noteOk: {
      color: colors.ok,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 10,
      textAlign: 'center',
    },
    noteErr: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 10,
      textAlign: 'center',
    },
  });
