import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Sheet } from '@/components/ui';
import { clipFilmEntries, clipShortSide, filmUpscaleInfo } from '@/lib/clips';
import type { ClipSize } from '@/lib/clips';
import { exportFilm, filmExportSupported, measureClipSize } from '@/lib/filmExport';
import { releaseMediaUrl, resolveMediaUrl } from '@/lib/media';
import { loc } from '@/lib/i18n';
import {
  FILM_TIERS,
  filmFileBase,
  filmTierDef,
  filmTierUnlocked,
  formatUsd,
} from '@/lib/purchases';
import { ME } from '@/lib/players';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, FilmTier, Side } from '@/lib/types';

type ExportState =
  | { kind: 'idle' }
  | { kind: 'running'; clip: number; total: number }
  | { kind: 'done'; file: string; skipped: number }
  | { kind: 'error'; unsupported: boolean };

/**
 * Quality picker and export of the finished film. 720p downloads right away,
 * sharper tiers show their one-time price and lead to the paywall. When the
 * clips are lower resolution than the selected tier, the sheet says that the
 * file gets upscaled. The file is created on the device in real time.
 */
export function FilmExportSheet({
  visible,
  challenge,
  side = ME,
  onClose,
}: {
  visible: boolean;
  challenge: Challenge;
  side?: Side;
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const router = useRouter();
  const { purchases, lang, saveClipSizes } = useStore();
  const native = Platform.OS !== 'web';
  const supported = !native && filmExportSupported();
  const entries = clipFilmEntries(challenge, side);

  const [tier, setTier] = useState<FilmTier>('720p');
  const [state, setState] = useState<ExportState>({ kind: 'idle' });
  const [wasVisible, setWasVisible] = useState(visible);
  const cancelRef = useRef(false);

  // Every open starts at the best unlocked tier with a clean status. After a
  // purchase on the paywall the sheet opens again on the newly bought tier.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      let best: FilmTier = '720p';
      for (const item of FILM_TIERS) {
        if (filmTierUnlocked(purchases, challenge.id, item.id)) best = item.id;
      }
      setTier(best);
      setState({ kind: 'idle' });
    }
  }

  useEffect(() => {
    cancelRef.current = !visible;
  }, [visible]);

  // Clips from older versions carry no resolution. Measure them once on this
  // device so the upscale notice uses their real size.
  useEffect(() => {
    if (!visible || !supported) return;
    const missing = entries.filter((entry) => clipShortSide(entry.log) === undefined);
    if (missing.length === 0) return;
    let active = true;
    void (async () => {
      const found: Record<string, ClipSize> = {};
      for (const entry of missing) {
        const url = await resolveMediaUrl(entry.video);
        if (!url) continue;
        const size = await measureClipSize(url);
        releaseMediaUrl(entry.video, url);
        if (size) found[entry.log.id] = size;
      }
      if (active && Object.keys(found).length > 0) saveClipSizes(challenge.id, found);
    })();
    return () => {
      active = false;
    };
    // A fresh open or another film measures again; stored sizes end the work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, supported, challenge.id, saveClipSizes]);

  const def = filmTierDef(tier);
  const unlocked = filmTierUnlocked(purchases, challenge.id, tier);
  const upscale = filmUpscaleInfo(entries, tier);
  const running = state.kind === 'running';

  const runExport = async () => {
    if (running || !supported || !unlocked) return;
    cancelRef.current = false;
    setState({ kind: 'running', clip: 1, total: entries.length });
    const res = await exportFilm({
      clips: entries.map((entry) => ({ video: entry.video })),
      tier,
      baseName: filmFileBase(loc(challenge.title, lang), tier),
      onProgress: (clip, total) => setState({ kind: 'running', clip, total }),
      isCancelled: () => cancelRef.current,
    });
    if (res.ok) setState({ kind: 'done', file: res.fileName, skipped: res.skipped });
    else if (res.reason === 'cancelled') setState({ kind: 'idle' });
    else setState({ kind: 'error', unsupported: res.reason === 'unsupported' });
  };

  const selectTier = (next: FilmTier) => {
    if (running) return;
    setTier(next);
    setState({ kind: 'idle' });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('filmExportTitle')}>
      <View testID="film-export-sheet">
        <Text style={styles.intro}>{t('filmExportIntro')}</Text>

        <View accessibilityRole="radiogroup" style={styles.tiers}>
          {FILM_TIERS.map((item) => {
            const owned = filmTierUnlocked(purchases, challenge.id, item.id);
            const paid = item.priceUsd > 0;
            const selected = tier === item.id;
            const right = !paid
              ? t('filmTierFree')
              : owned
                ? t('filmTierOwned')
                : formatUsd(item.priceUsd, lang);
            return (
              <Pressable
                key={item.id}
                onPress={() => selectTier(item.id)}
                disabled={running}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: running }}
                accessibilityLabel={`${item.label}, ${right}`}
                testID={`film-tier-${item.id}`}
                style={({ pressed }) => [
                  styles.tierRow,
                  selected && styles.tierRowOn,
                  pressed && !running && { opacity: 0.75 },
                ]}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? colors.me : colors.faint}
                />
                <Text style={styles.tierLabel}>{item.label}</Text>
                <View style={{ flex: 1 }} />
                {paid && owned ? (
                  <Ionicons name="checkmark-circle" size={17} color={colors.ok} />
                ) : null}
                <Text
                  style={[
                    styles.tierRight,
                    paid && owned && { color: colors.ok },
                    selected && { color: colors.text },
                  ]}
                >
                  {right}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {upscale.below > 0 && upscale.lowest !== null ? (
          <View style={styles.noteBox} testID="film-export-upscale">
            <Ionicons name="information-circle-outline" size={19} color={colors.gold} />
            <Text style={styles.noteText}>
              {t('filmExportUpscale', { tier: def.label, source: `${upscale.lowest}p` })}
            </Text>
          </View>
        ) : null}

        {native ? (
          <View style={styles.infoBox} testID="film-export-native">
            <Ionicons name="phone-portrait-outline" size={19} color={colors.muted} />
            <Text style={styles.infoText}>{t('filmExportNative')}</Text>
          </View>
        ) : !supported ? (
          <View style={styles.infoBox} testID="film-export-unsupported">
            <Ionicons name="alert-circle-outline" size={19} color={colors.muted} />
            <Text style={styles.infoText}>{t('filmExportUnsupported')}</Text>
          </View>
        ) : !unlocked ? (
          <View style={styles.actions}>
            <Text style={styles.priceLine}>{t('filmTierOnce')}</Text>
            <Button
              label={t('filmTierBuy', {
                tier: def.label,
                price: formatUsd(def.priceUsd, lang),
              })}
              icon="lock-open-outline"
              onPress={() => {
                // Close first: on web the sheet stays above the next screen and would block taps.
                onClose();
                router.push({
                  pathname: '/paywall',
                  params: { product: 'film', id: challenge.id, tier },
                });
              }}
              testID="film-tier-buy"
            />
          </View>
        ) : running ? (
          <View style={styles.actions} testID="film-export-progress">
            <Text style={styles.progressText}>
              {t('filmExportProgress', { i: state.clip, n: state.total })}
            </Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${
                      state.total > 0 ? Math.min(100, (state.clip / state.total) * 100) : 0
                    }%`,
                  },
                ]}
              />
            </View>
            <Button
              label={t('cancel')}
              variant="secondary"
              onPress={() => {
                cancelRef.current = true;
              }}
              testID="film-export-cancel"
              style={{ marginTop: 10 }}
            />
          </View>
        ) : (
          <View style={styles.actions}>
            <Button
              label={t('filmTierDownload', { tier: def.label })}
              icon="download-outline"
              onPress={() => void runExport()}
              testID="film-export-download"
            />
            <Text style={styles.hint}>{t('filmExportHint')}</Text>
            {state.kind === 'done' ? (
              <>
                <Text style={styles.done} testID="film-export-done">
                  {t('filmExportDone', { file: state.file })}
                </Text>
                {state.skipped > 0 ? (
                  <View style={styles.warnBox} testID="film-export-skipped">
                    <Ionicons name="alert-circle-outline" size={17} color={colors.gold} />
                    <Text style={styles.warnText}>
                      {t('filmExportSkipped', { n: state.skipped })}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
            {state.kind === 'error' ? (
              <View style={styles.errBox} testID="film-export-error">
                <Ionicons name="alert-circle" size={17} color={colors.danger} />
                <Text style={styles.errText}>
                  {t(state.unsupported ? 'filmExportUnsupported' : 'filmExportFailed')}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    intro: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '500',
    },
    tiers: {
      gap: 8,
      marginTop: 12,
    },
    tierRow: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface2,
    },
    tierRowOn: {
      borderColor: colors.meBorder,
      backgroundColor: colors.meSoft,
    },
    tierLabel: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
    },
    tierRight: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    noteBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    noteText: {
      flex: 1,
      color: colors.text,
      fontSize: 13.5,
      lineHeight: 19.5,
      fontWeight: '600',
    },
    infoBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    infoText: {
      flex: 1,
      color: colors.muted,
      fontSize: 13.5,
      lineHeight: 19.5,
      fontWeight: '600',
    },
    actions: {
      marginTop: 14,
    },
    priceLine: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '700',
      marginBottom: 8,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    progressText: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surface2,
      overflow: 'hidden',
      marginTop: 8,
    },
    fill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.me,
    },
    done: {
      color: colors.ok,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 10,
    },
    errBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
    },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    warnText: {
      flex: 1,
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '600',
      lineHeight: 19.5,
    },
  });
