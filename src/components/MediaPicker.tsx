import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/text';
import { IconButton, IoniconName } from '@/components/ui';
import { TKey } from '@/lib/i18n';
import { cameraAvailable, pickMedia, MediaSource } from '@/lib/media';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { LogMedia } from '@/lib/types';

function MediaButton({
  icon,
  label,
  onPress,
  busy,
  testID,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  busy: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        { opacity: busy ? 0.5 : pressed ? 0.75 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.muted} />
      ) : (
        <Ionicons name={icon} size={17} color={colors.text} />
      )}
      <Text style={styles.btnLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Attach a proof photo or video to an entry. Native asks for camera and
 * gallery permissions and records photos or videos through expo-image-picker.
 * The browser has no native camera bridge and falls back to the file picker
 * (photos and videos); on mobile browsers the camera option appears too.
 */
export function MediaPicker({
  media,
  onChange,
  onPreview,
  testIDPrefix = 'proof',
}: {
  media?: LogMedia;
  onChange: (media: LogMedia | undefined) => void;
  /** When set, tapping the preview opens the full-screen viewer. */
  onPreview?: () => void;
  testIDPrefix?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<TKey | null>(null);
  const [showCamera, setShowCamera] = useState(Platform.OS !== 'web');
  const [webDetected, setWebDetected] = useState(Platform.OS !== 'web');

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    cameraAvailable().then((ok) => {
      if (!active) return;
      setShowCamera(ok);
      setWebDetected(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const pick = async (source: MediaSource) => {
    if (busy) return;
    setNotice(null);
    setBusy(true);
    const result = await pickMedia(source);
    setBusy(false);
    if (result.ok) {
      onChange(result.media);
      return;
    }
    if (result.reason === 'cancelled') return;
    if (result.reason === 'permission') setNotice('mediaPermission');
    else if (result.reason === 'unavailable') setNotice('mediaUnavailable');
    else setNotice('mediaError');
  };

  const hasMedia = !!(media?.photo || media?.video);
  const preview = hasMedia && media ? (
    <MediaThumb media={media} size={64} testID={`${testIDPrefix}-thumb`} />
  ) : null;

  return (
    <View>
      {hasMedia && media ? (
        <View style={styles.previewRow}>
          {onPreview ? (
            <Pressable
              onPress={onPreview}
              accessibilityRole="button"
              accessibilityLabel={media.video ? t('playVideo') : t('viewPhoto')}
              testID={`${testIDPrefix}-preview`}
              style={({ pressed }) => (pressed ? { opacity: 0.8 } : null)}
            >
              {preview}
            </Pressable>
          ) : (
            preview
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.attached}>{t('proofAttached')}</Text>
            {media.video ? <Text style={styles.kind}>{t('mediaVideo')}</Text> : null}
          </View>
          <IconButton
            icon="close"
            size={32}
            onPress={() => {
              setNotice(null);
              onChange(undefined);
            }}
            color={colors.muted}
            bg={colors.surface2}
            borderColor={colors.border}
            accessibilityLabel={t('removeProof')}
            testID={`${testIDPrefix}-remove`}
          />
        </View>
      ) : null}

      <View style={styles.btnRow}>
        {showCamera ? (
          <MediaButton
            icon="camera-outline"
            label={t('captureMedia')}
            onPress={() => pick('camera')}
            busy={busy}
            testID={`${testIDPrefix}-pick-camera`}
          />
        ) : null}
        <MediaButton
          icon="images-outline"
          label={Platform.OS === 'web' ? t('chooseMediaFile') : t('chooseMediaLibrary')}
          onPress={() => pick('library')}
          busy={busy}
          testID={`${testIDPrefix}-pick-library`}
        />
      </View>

      {Platform.OS === 'web' && webDetected && !showCamera ? (
        <Text style={styles.hint}>{t('webMediaHint')}</Text>
      ) : null}
      {notice ? (
        <Text style={styles.notice} testID={`${testIDPrefix}-notice`}>
          {t(notice)}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    previewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 10,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    attached: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
    },
    kind: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 2,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 8,
    },
    btn: {
      flexGrow: 1,
      flexBasis: 0,
      minHeight: 48,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    btnLabel: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '800',
      flexShrink: 1,
      textAlign: 'center',
    },
    hint: {
      color: colors.faint,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 8,
    },
    notice: {
      color: colors.danger,
      fontSize: 12.5,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 8,
    },
  });
