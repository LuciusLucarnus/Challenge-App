import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { Button, IconButton } from '@/components/ui';
import { releaseMediaUrl, resolveMediaUrl } from '@/lib/media';
import { useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { LogMedia } from '@/lib/types';

function VideoPlayer({ url }: { url: string }) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });
  return (
    <View style={styles.videoWrap} testID="media-modal-video">
      <VideoView
        style={styles.video}
        player={player}
        nativeControls
        contentFit="contain"
        accessibilityLabel={t('playVideo')}
      />
    </View>
  );
}

function VideoProof({ uri }: { uri: string }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [url, setUrl] = useState<string | undefined>(() =>
    uri.startsWith('idb:') ? undefined : uri,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Plain file URIs and data URLs load directly; only IndexedDB references
    // need an async blob URL. The component is keyed by uri, so it mounts once.
    if (!uri.startsWith('idb:')) return;
    let alive = true;
    let made: string | undefined;
    resolveMediaUrl(uri)
      .then((resolved) => {
        if (!alive) {
          releaseMediaUrl(uri, resolved);
          return;
        }
        made = resolved;
        if (resolved) setUrl(resolved);
        else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      releaseMediaUrl(uri, made);
    };
  }, [uri]);

  if (failed) {
    return <Text style={styles.missing}>{t('mediaError')}</Text>;
  }
  if (!url) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator color={colors.me} size="large" />
      </View>
    );
  }
  return <VideoPlayer url={url} />;
}

/**
 * Full-screen preview for a proof: image or video (with playback controls).
 * Tap outside or the close button to dismiss. With onRemove a remove button
 * is shown below the media.
 */
export function MediaModal({
  media,
  onClose,
  onRemove,
  caption,
  subline,
  onShare,
}: {
  media?: LogMedia | null;
  onClose: () => void;
  onRemove?: () => void;
  /** Quiet text under the media, e.g. day number, date and challenge of a clip. */
  caption?: string;
  subline?: string;
  /** Shares the video file. Shown as a button under the caption. */
  onShare?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const insets = useSafeAreaInsets();
  const open = !!(media && (media.photo || media.video));
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={t('close')}
        />
        {media?.video ? (
          <VideoProof key={media.video} uri={media.video} />
        ) : media?.photo ? (
          <Image
            source={{ uri: media.photo }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={t('viewPhoto')}
            testID="media-modal-image"
          />
        ) : null}
        <View style={[styles.closePos, { top: insets.top + 10 }]}>
          <IconButton
            icon="close"
            onPress={onClose}
            size={40}
            accessibilityLabel={t('close')}
            testID="media-modal-close"
          />
        </View>
        {open && onRemove ? (
          <View style={[styles.removePos, { bottom: insets.bottom + 26 }]}>
            <Button
              label={t('removeProof')}
              icon="trash-outline"
              variant="danger"
              small
              onPress={onRemove}
              testID="media-modal-remove"
            />
          </View>
        ) : null}
        {open && (caption || onShare) ? (
          <View style={[styles.captionPos, { bottom: insets.bottom + 22 }]} testID="media-modal-caption">
            {caption ? <Text style={styles.captionText}>{caption}</Text> : null}
            {subline ? <Text style={styles.sublineText}>{subline}</Text> : null}
            {onShare ? (
              <Button
                label={t('filmClipShare')}
                icon="share-outline"
                variant="secondary"
                small
                onPress={onShare}
                testID="media-modal-share"
                style={{ marginTop: 10 }}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bgOuter,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    image: {
      width: '100%',
      height: '78%',
      borderRadius: 16,
      backgroundColor: colors.surface,
    },
    videoWrap: {
      width: '100%',
      height: '70%',
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    video: {
      width: '100%',
      height: '100%',
    },
    loadingBox: {
      width: '100%',
      height: '60%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    missing: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '600',
      textAlign: 'center',
      paddingHorizontal: 20,
    },
    closePos: {
      position: 'absolute',
      right: 16,
    },
    removePos: {
      position: 'absolute',
      alignSelf: 'center',
    },
    captionPos: {
      position: 'absolute',
      left: 20,
      right: 20,
      alignItems: 'center',
    },
    captionText: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
      lineHeight: 21,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    sublineText: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
      textAlign: 'center',
      marginTop: 2,
    },
  });
