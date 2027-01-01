import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Chip, FieldLabel, Sheet } from '@/components/ui';
import { loc } from '@/lib/i18n';
import { remainingLives } from '@/lib/lives';
import { isParticipant, ME, participantIds, playerName } from '@/lib/players';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

/**
 * Short prompt before a life is lost: who lost it and which forbidden action
 * caused it. Used on the challenge detail page and in head-to-head.
 */
export function LoseLifeSheet({
  challenge,
  visible,
  sides,
  onClose,
}: {
  challenge: Challenge | null;
  visible: boolean;
  /** Participants to choose from. Defaults to everyone in the challenge. */
  sides?: Side[];
  onClose: () => void;
}) {
  const t = useT();
  if (!challenge || !challenge.lives) return null;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('loseLife')}>
      {visible ? (
        <LoseLifeForm challenge={challenge} sides={sides} onClose={onClose} />
      ) : null}
    </Sheet>
  );
}

function LoseLifeForm({
  challenge,
  sides,
  onClose,
}: {
  challenge: Challenge;
  sides?: Side[];
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { loseLife, meName, lang } = useStore();
  const t = useT();
  const triggers = challenge.lives?.triggers ?? [];
  const ids = (sides ?? participantIds(challenge)).filter((id) => isParticipant(challenge, id));
  const [side, setSide] = useState<Side>(ids[0] ?? ME);
  const [triggerIndex, setTriggerIndex] = useState(0);
  const labelOf = (id: Side) => (id === ME ? t('you') : playerName(challenge, id, meName));

  const confirm = () => {
    loseLife(challenge.id, side, triggerIndex);
    onClose();
  };

  return (
    <>
      <Text style={styles.hint}>{t('livesDesc')}</Text>

      <FieldLabel>{t('forWhom')}</FieldLabel>
      <View style={styles.chips}>
        {ids.map((id) => (
          <Chip
            key={id}
            label={labelOf(id)}
            selected={side === id}
            onPress={() => setSide(id)}
            style={styles.chip}
            testID={`lose-side-${id}`}
          />
        ))}
      </View>

      <View style={{ marginTop: 18 }}>
        <FieldLabel>{t('loseLifeTrigger')}</FieldLabel>
        <View style={styles.chips}>
          {triggers.map((trigger, i) => (
            <Chip
              key={i}
              label={loc(trigger, lang)}
              selected={triggerIndex === i}
              onPress={() => setTriggerIndex(i)}
              style={styles.chip}
              testID={`lose-trigger-${i}`}
            />
          ))}
        </View>
      </View>

      <Button
        label={t('loseLife')}
        icon="heart-dislike-outline"
        variant="danger"
        onPress={confirm}
        style={{ marginTop: 20 }}
        testID="lose-life-confirm"
      />
      <Text style={[styles.hint, { color: colors.faint }]}>
        {t('livesRemaining', {
          n: remainingLives(challenge, side),
          total: challenge.lives?.start ?? 0,
        })}
      </Text>
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    hint: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      marginBottom: 14,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      minWidth: 48,
    },
  });
