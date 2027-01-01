import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { FilmPriceNotice } from '@/components/FilmPriceNotice';
import { Card, ChoiceRow, Toggle } from '@/components/ui';
import { escalationEnabled } from '@/lib/escalation';
import { TKey } from '@/lib/i18n';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  PROOF_LEVELS,
  TRACKING_KINDS,
  usesChecklist,
  usesDailyTasks,
} from '@/lib/tracking';
import { Challenge, ProofLevel, TrackingKind } from '@/lib/types';

function trackingTitle(kind: TrackingKind): TKey {
  return kind === 'sum' ? 'trackingSum' : kind === 'best' ? 'trackingBest' : 'trackingChecklist';
}
function trackingDesc(kind: TrackingKind): TKey {
  return kind === 'sum'
    ? 'trackingSumDesc'
    : kind === 'best'
      ? 'trackingBestDesc'
      : 'trackingChecklistDesc';
}
function proofTitle(level: ProofLevel): TKey {
  return level === 'none' ? 'proofNone' : level === 'optional' ? 'proofOptional' : 'proofRequired';
}
function proofDesc(level: ProofLevel): TKey {
  return level === 'none'
    ? 'proofNoneDesc'
    : level === 'optional'
      ? 'proofOptionalDesc'
      : 'proofRequiredDesc';
}

/**
 * Settings on the detail page: how entries are tracked (counter, best value,
 * checklist) and which proof entries need. Changing the kind keeps every
 * existing entry.
 */
export function TrackingSettingsCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { setTracking, setProof, setDailyClip } = useStore();
  // Escalation challenges always add up amounts per day; tracking kind and daily clip do not apply.
  const escOn = escalationEnabled(challenge);

  return (
    <Card style={styles.card} testID="tracking-settings">
      <View style={styles.head}>
        <Ionicons name={escOn ? 'camera-outline' : 'options-outline'} size={17} color={colors.me} />
        <Text style={styles.title}>{escOn ? t('proofSection') : t('trackingSection')}</Text>
      </View>
      {!escOn ? (
        <>
      <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
        {TRACKING_KINDS.map((kind) => (
          <ChoiceRow
            key={kind}
            title={t(trackingTitle(kind))}
            desc={t(trackingDesc(kind))}
            selected={challenge.tracking === kind}
            onPress={() => setTracking(challenge.id, kind)}
            testID={`set-tracking-${kind}`}
          />
        ))}
      </View>
      <Text style={styles.hint}>{t('trackingChangeHint')}</Text>

      <View style={styles.rule} />

      <View style={styles.head}>
        <Ionicons name="camera-outline" size={17} color={colors.me} />
        <Text style={styles.title}>{t('proofSection')}</Text>
      </View>
        </>
      ) : null}
      <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
        {PROOF_LEVELS.map((level) => (
          <ChoiceRow
            key={level}
            title={t(proofTitle(level))}
            desc={t(proofDesc(level))}
            selected={challenge.proof === level}
            onPress={() => setProof(challenge.id, level)}
            testID={`set-proof-${level}`}
          />
        ))}
      </View>
      {challenge.proof === 'required' && usesDailyTasks(challenge) ? (
        <Text style={styles.hint} testID="proof-daily-hint">
          {t('proofDailyHint')}
        </Text>
      ) : null}
      {challenge.proof === 'required' && usesChecklist(challenge) ? (
        <Text style={styles.hint} testID="proof-checklist-hint">
          {t('proofChecklistHint')}
        </Text>
      ) : null}

      {!escOn ? (
        <>
      <View style={styles.rule} />

      <View style={styles.toggleRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.head}>
            <Ionicons name="videocam-outline" size={17} color={colors.me} />
            <Text style={styles.title}>{t('dailyClipToggle')}</Text>
          </View>
          <Text style={styles.toggleSub}>
            {challenge.dailyClip && challenge.clipCounts
              ? t('dailyClipCountsDesc')
              : t('dailyClipEditDesc')}
          </Text>
        </View>
        <Toggle
          value={challenge.dailyClip === true}
          onValueChange={(v) => setDailyClip(challenge.id, v)}
          accessibilityLabel={t('dailyClipToggle')}
          testID="set-daily-clip"
        />
      </View>
      {challenge.dailyClip === true ? <FilmPriceNotice testID="set-film-price-notice" /> : null}
        </>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 18,
      padding: 16,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginBottom: 8,
    },
    title: {
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '900',
      flexShrink: 1,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    rule: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 14,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    toggleSub: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
    },
  });
