import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MediaModal } from '@/components/MediaModal';
import { MediaPicker } from '@/components/MediaPicker';
import { Text, TextInput } from '@/components/text';
import {
  Button,
  Chip,
  FieldLabel,
  useInputStyle,
  Segmented,
  Sheet,
} from '@/components/ui';
import { escalationEnabled, escalationOutcome } from '@/lib/escalation';
import { loc } from '@/lib/i18n';
import { removeMedia } from '@/lib/media';
import { ME, participantIds, playerName } from '@/lib/players';
import { formatNumber } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { usesPenaltySheet } from '@/lib/tracking';
import { Challenge, LogMedia, Side } from '@/lib/types';

function parseAmount(text: string): number {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

function plainNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * The form mounts fresh every time the sheet opens, so it always starts
 * empty without any state-resetting effects.
 */
export function LogSheet({
  challenge,
  visible,
  initialSide = 'me',
  onClose,
}: {
  challenge: Challenge | null;
  visible: boolean;
  initialSide?: Side;
  onClose: () => void;
}) {
  const t = useT();
  if (!challenge) return null;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('addEntry')}>
      {visible ? (
        <LogForm challenge={challenge} initialSide={initialSide} onClose={onClose} />
      ) : null}
    </Sheet>
  );
}

function LogForm({
  challenge,
  initialSide,
  onClose,
}: {
  challenge: Challenge;
  initialSide: Side;
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const { addValueLog, addPenaltyLog, meName, lang } = useStore();
  const t = useT();
  // Players who missed a completed day are out: the sheet must not offer them and drop the entry silently.
  const allIds = participantIds(challenge);
  const outSides = escalationEnabled(challenge) ? escalationOutcome(challenge).out : [];
  const openIds = allIds.filter((id) => !outSides.includes(id));
  const ids = openIds.length > 0 ? openIds : allIds;
  const [side, setSide] = useState<Side>(ids.includes(initialSide) ? initialSide : ids[0] ?? ME);
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [reasonId, setReasonId] = useState<string | null>(null);
  const [media, setMedia] = useState<LogMedia | undefined>(undefined);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState(false);
  const [proofError, setProofError] = useState(false);
  // Tracks the draft proof so a replaced or abandoned pick is cleaned up again.
  const mediaRef = useRef<LogMedia | undefined>(undefined);
  const submittedRef = useRef(false);
  useEffect(() => {
    return () => {
      if (!submittedRef.current && mediaRef.current) void removeMedia(mediaRef.current);
    };
  }, []);

  const isPenalty = usesPenaltySheet(challenge);
  const proof = challenge.proof;
  const proofRequired = proof === 'required';
  const quickAdds = challenge.type === 'custom' ? [1, 5, 10, 25] : [10, 25, 50, 100];
  const amountLabel =
    challenge.type === 'money'
      ? t('incomeLabel')
      : challenge.type === 'savings'
        ? t('savedLabel')
        : isPenalty
          ? t('penaltyLabel')
          : t('valueLabel');
  const unitText = challenge.type === 'points' ? t('ptsShort') : challenge.unit;
  const penaltyText = `${formatNumber(challenge.penaltyPerMiss ?? 0, lang)} ${challenge.unit}`;
  const parsed = parseAmount(amountText);

  const addQuick = (v: number) => {
    const current = Number.isFinite(parseAmount(amountText))
      ? parseAmount(amountText)
      : 0;
    setAmountText(plainNumber(current + v));
    setError(false);
  };

  const applyMedia = (next: LogMedia | undefined) => {
    const prev = mediaRef.current;
    const changed = prev?.photo !== next?.photo || prev?.video !== next?.video;
    if (prev && changed) void removeMedia(prev);
    mediaRef.current = next;
    setMedia(next);
    setProofError(false);
  };

  const submit = () => {
    if (!isPenalty && (!Number.isFinite(parsed) || parsed <= 0)) {
      setError(true);
      return;
    }
    // Required proof blocks saving until a photo or video is attached.
    if (proofRequired && !media) {
      setProofError(true);
      return;
    }
    submittedRef.current = true;
    if (isPenalty) {
      const reason = challenge.tasks.find((task) => task.id === reasonId)?.title;
      addPenaltyLog(challenge.id, side, reason, media);
      onClose();
      return;
    }
    addValueLog(challenge.id, side, parsed, note, media);
    onClose();
  };

  const proofField =
    proof === 'none' ? null : (
      <View style={{ marginTop: 18 }}>
        <FieldLabel>
          {proofRequired ? t('proofLabelRequired') : t('proofLabelOptional')}
        </FieldLabel>
        <MediaPicker
          media={media}
          onChange={applyMedia}
          onPreview={media ? () => setPreviewOpen(true) : undefined}
          testIDPrefix="proof"
        />
        {proofRequired ? (
          <Text style={styles.proofHint} testID="proof-required-hint">
            {t('proofRequiredHint')}
          </Text>
        ) : null}
        {proofError ? (
          <View style={styles.proofError} testID="log-proof-error">
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.proofErrorText}>{t('errProofRequired')}</Text>
          </View>
        ) : null}
      </View>
    );

  return (
    <>
      <FieldLabel>{t('forWhom')}</FieldLabel>
      {ids.length <= 2 ? (
        <Segmented<Side>
          value={side}
          onChange={setSide}
          options={ids.map((id) => ({
            value: id,
            label: id === ME ? `${t('you')} (${meName})` : playerName(challenge, id, meName),
          }))}
        />
      ) : (
        <View style={styles.peopleChips}>
          {ids.map((id) => (
            <Chip
              key={id}
              label={id === ME ? `${t('you')} (${meName})` : playerName(challenge, id, meName)}
              selected={side === id}
              onPress={() => setSide(id)}
            />
          ))}
        </View>
      )}

      {isPenalty ? (
        <>
          <View style={{ marginTop: 18 }}>
            <FieldLabel>{t('penaltyReason')}</FieldLabel>
            <View style={styles.chips}>
              {challenge.tasks.map((task) => (
                <Chip
                  key={task.id}
                  label={loc(task.title, lang)}
                  selected={reasonId === task.id}
                  onPress={() =>
                    setReasonId((prev) => (prev === task.id ? null : task.id))
                  }
                />
              ))}
            </View>
          </View>

          <View style={styles.penaltyBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.penaltyLabel}>{t('penaltyLabel')}</Text>
              <Text style={styles.penaltyHint}>
                {t('tasksHintPenalty', { amount: penaltyText })}
              </Text>
            </View>
            <Text style={styles.penaltyAmount}>{penaltyText}</Text>
          </View>

          {proofField}

          <Button
            label={`${t('penaltyCta')} · ${penaltyText}`}
            icon="warning-outline"
            onPress={submit}
            style={{ marginTop: 18 }}
          />
        </>
      ) : (
        <>
          <View style={{ marginTop: 18 }}>
            <FieldLabel>{amountLabel}</FieldLabel>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TextInput
                value={amountText}
                onChangeText={(text) => {
                  setAmountText(text);
                  setError(false);
                }}
                placeholder={t('amountPlaceholder')}
                placeholderTextColor={colors.faint}
                keyboardType="decimal-pad"
                selectionColor={colors.me}
                style={[inputStyle, styles.amountInput]}
                testID="log-amount-input"
              />
              <Text style={styles.unitText}>{unitText}</Text>
            </View>
            <View style={styles.chips}>
              {quickAdds.map((v) => (
                <Chip key={v} label={`+${v}`} onPress={() => addQuick(v)} />
              ))}
            </View>
          </View>

          <View style={{ marginTop: 18 }}>
            <FieldLabel>{t('noteLabel')}</FieldLabel>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('notePlaceholder')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              style={inputStyle}
              maxLength={80}
            />
          </View>

          {proofField}

          {error ? <Text style={styles.error}>{t('errAmount')}</Text> : null}

          <Button
            label={t('logCta')}
            icon="add"
            onPress={submit}
            style={{ marginTop: 18 }}
            testID="log-submit"
          />
        </>
      )}

      <MediaModal media={previewOpen ? media : null} onClose={() => setPreviewOpen(false)} />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  peopleChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  unitText: {
    color: colors.muted,
    fontSize: 18,
    fontWeight: '800',
    minWidth: 28,
  },
  penaltyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  penaltyLabel: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  penaltyHint: {
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  penaltyAmount: {
    color: colors.danger,
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  proofHint: {
    color: colors.faint,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    marginTop: 8,
  },
  proofError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  proofErrorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  error: {
    color: colors.danger,
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 12,
  },
});
