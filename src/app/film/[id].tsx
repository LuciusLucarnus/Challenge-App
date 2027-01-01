import Ionicons from '@expo/vector-icons/Ionicons';
import { useEventListener } from 'expo';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, EmptyState, IconButton } from '@/components/ui';
import { FilmExportSheet } from '@/components/FilmExportSheet';
import {
  clipFilmEntries,
  clipFilmedCount,
  clipPlanDays,
  filmGapBefore,
  filmShareMessage,
  nextFilmIndex,
} from '@/lib/clips';
import { formatDay } from '@/lib/date';
import { loc } from '@/lib/i18n';
import { releaseMediaUrl, resolveMediaUrl, shareClipVideo } from '@/lib/media';
import { ME } from '@/lib/players';
import { shareText } from '@/lib/shareText';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

type ShareNote = 'shared' | 'copied' | 'error' | null;

interface FilmPlayerHandle {
  play: () => void;
  pause: () => void;
}

/**
 * One clip of the film. Each clip gets its own player started with the clip
 * URL, so the next clip starts as soon as the previous one ends. Nothing is
 * merged or uploaded.
 */
const FilmPlayer = forwardRef<
  FilmPlayerHandle,
  {
    uri: string;
    onEnded: () => void;
    onError: () => void;
    onPlaying: (playing: boolean) => void;
    onProgress: (positionMs: number, durationMs: number) => void;
  }
>(function FilmPlayer({ uri, onEnded, onError, onPlaying, onProgress }, ref) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.2;
  });

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        try {
          player.play();
        } catch {
          // The button below retries if the browser blocks autoplay.
        }
      },
      pause: () => {
        try {
          player.pause();
        } catch {
          // Nothing is playing yet.
        }
      },
    }),
    [player],
  );

  useEventListener(player, 'playToEnd', () => {
    onEnded();
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    onPlaying(isPlaying);
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') {
      onError();
      return;
    }
    if (status === 'readyToPlay') {
      const d = player.duration;
      onProgress(player.currentTime * 1000, Number.isFinite(d) && d > 0 ? d * 1000 : 0);
    }
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const d = player.duration;
    onProgress(
      Number.isFinite(currentTime) ? currentTime * 1000 : 0,
      Number.isFinite(d) && d > 0 ? d * 1000 : 0,
    );
  });

  // Start this clip as soon as it is on screen.
  useEffect(() => {
    try {
      player.play();
    } catch {
      // The play button starts the clip manually.
    }
  }, [player]);

  return (
    <View style={styles.videoFill} testID="film-video-player">
      <VideoView
        style={styles.video}
        player={player}
        contentFit="contain"
        nativeControls
        accessibilityLabel={t('filmTitle')}
      />
    </View>
  );
});

/**
 * Year film: plays the saved clips in date order as one continuous film,
 * without any server conversion. Missing days are skipped with a quiet note.
 * Progress and pause stay visible; the film can be shared as text summary
 * and the current clip as a video file.
 */
export default function FilmScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string | string[]; side?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const sideParam = Array.isArray(params.side) ? params.side[0] : params.side;
  const { challenges, lang } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const challenge = challenges.find((c) => c.id === id);
  const side =
    sideParam && sideParam !== ME && challenge?.rivals?.some((r) => r.id === sideParam)
      ? sideParam
      : ME;

  const entries = useMemo(
    () => (challenge ? clipFilmEntries(challenge, side) : []),
    [challenge, side],
  );
  const entriesRef = useRef(entries);
  const total = challenge ? clipPlanDays(challenge) : 1;
  const filmed = challenge ? clipFilmedCount(challenge, side) : 0;

  const [index, setIndex] = useState(0);
  const [floatUrl, setClipUrl] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [gapBefore, setGapBefore] = useState(0);
  const [shareNote, setShareNote] = useState<ShareNote>(null);
  const [clipShareNote, setClipShareNote] = useState<ShareNote>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const indexRef = useRef(0);
  const urlRef = useRef<string | undefined>(undefined);
  const startedRef = useRef(false);
  const playerRef = useRef<FilmPlayerHandle>(null);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const goTo = useCallback(
    async (next: number) => {
      const list = entriesRef.current;
      if (next < 0 || next >= list.length) return;
      indexRef.current = next;
      setIndex(next);
      setFailed(false);
      setEnded(false);
      setPlaying(false);
      setPositionMs(0);
      setDurationMs(0);
      setClipUrl(null);
      const entry = list[next];
      const prevDay = next > 0 ? list[next - 1].day : null;
      setGapBefore(filmGapBefore(challenge!, prevDay, entry.day));
      const url = await resolveMediaUrl(entry.video);
      if (indexRef.current !== next) {
        releaseMediaUrl(entry.video, url);
        return;
      }
      if (!url) {
        setFailed(true);
        return;
      }
      releaseMediaUrl(entry.video, urlRef.current);
      urlRef.current = url;
      setClipUrl(url);
    },
    [challenge],
  );

  // Release the temporary blob URL when leaving the screen.
  useEffect(
    () => () => {
      const url = urlRef.current;
      if (url && url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // already gone
        }
      }
      urlRef.current = undefined;
    },
    [],
  );

  // Start with the first clip as soon as the screen opens.
  useEffect(() => {
    if (startedRef.current || entries.length === 0) return;
    startedRef.current = true;
    void goTo(0);
  }, [entries.length, goTo]);

  const handleEnded = useCallback(() => {
    const next = nextFilmIndex(indexRef.current, entriesRef.current.length);
    if (next !== null) {
      void goTo(next);
    } else {
      setEnded(true);
      setPlaying(false);
    }
  }, [goTo]);
  const handleError = useCallback(() => {
    setFailed(true);
    setPlaying(false);
  }, []);
  const handlePlaying = useCallback((value: boolean) => {
    setPlaying(value);
  }, []);
  const handleProgress = useCallback((position: number, duration: number) => {
    setPositionMs(position);
    if (duration > 0) setDurationMs(duration);
  }, []);

  if (!challenge || challenge.dailyClip !== true) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
        <View style={{ alignSelf: 'flex-start' }}>
          <IconButton
            icon="chevron-back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityLabel={t('back')}
          />
        </View>
        <Card style={{ marginTop: 24 }}>
          <EmptyState icon="film-outline" title={t('notFound')} text={t('filmNoClips')} />
        </Card>
      </View>
    );
  }

  const title = loc(challenge.title, lang);
  const current = entries[Math.min(index, Math.max(0, entries.length - 1))];
  const clipCount = entries.length;
  const clipPct = durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;
  const overallPct = ended
    ? 100
    : clipCount > 0
      ? Math.min(100, ((index + clipPct) / clipCount) * 100)
      : 0;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/challenge/[id]', params: { id: challenge.id } });
  };

  const togglePlay = () => {
    if (failed) return;
    if (ended) {
      void goTo(0);
      return;
    }
    if (playing) playerRef.current?.pause();
    else playerRef.current?.play();
  };

  const skip = () => {
    const next = nextFilmIndex(indexRef.current, entriesRef.current.length);
    if (next !== null) {
      void goTo(next);
    } else {
      // The last clip could not be played: clear the error so the end screen
      // with replay is reachable.
      setFailed(false);
      setEnded(true);
      setPlaying(false);
    }
  };

  const shareFilm = async () => {
    setShareNote(null);
    setClipShareNote(null);
    const outcome = await shareText(filmShareMessage({ title, filmed, total, lang }));
    if (!outcome.ok) {
      setShareNote('error');
      return;
    }
    setShareNote(outcome.method === 'clipboard' ? 'copied' : 'shared');
  };

  const shareClip = async () => {
    if (!current) return;
    setClipShareNote(null);
    setShareNote(null);
    const ok = await shareClipVideo(current.video, `clip-tag-${current.dayNumber}-${current.day}`);
    setClipShareNote(ok ? 'shared' : 'error');
  };

  const toggleLabel = ended
    ? t('filmReplay')
    : playing
      ? t('filmPause')
      : index === 0 && positionMs === 0
        ? t('filmPlay')
        : t('filmResume');
  const toggleIcon = ended ? 'refresh' : playing ? 'pause' : 'play';

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.topBar}>
        <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} testID="film-back" />
        <Text style={styles.topTitle} testID="film-title">
          {t('filmTitle')}
        </Text>
        <IconButton
          icon="share-outline"
          onPress={() => void shareFilm()}
          color={colors.muted}
          bg="transparent"
          borderColor="transparent"
          accessibilityLabel={t('filmShare')}
          testID="film-share"
        />
      </View>

      <View style={styles.content}>
        {clipCount === 0 ? (
          <Card style={{ marginTop: 12 }}>
            <EmptyState icon="film-outline" title={t('filmCardTitle')} text={t('filmNoClips')} />
          </Card>
        ) : (
          <>
            <View style={styles.videoBox} testID="film-video">
              {floatUrl ? (
                <FilmPlayer
                  key={`${index}-${floatUrl}`}
                  ref={playerRef}
                  uri={floatUrl}
                  onEnded={handleEnded}
                  onError={handleError}
                  onPlaying={handlePlaying}
                  onProgress={handleProgress}
                />
              ) : !failed ? (
                <View style={styles.overlay}>
                  <ActivityIndicator color={colors.me} size="large" />
                </View>
              ) : null}
              {failed ? (
                <View style={styles.overlay} testID="film-failed">
                  <Ionicons name="alert-circle-outline" size={26} color={colors.muted} />
                  <Text style={styles.overlayTitle}>{t('filmUnplayable')}</Text>
                  <Button
                    label={t('filmSkip')}
                    icon="play-skip-forward-outline"
                    variant="secondary"
                    onPress={skip}
                    testID="film-skip"
                    style={{ alignSelf: 'stretch', marginTop: 8 }}
                  />
                </View>
              ) : ended ? (
                <View style={styles.overlay} testID="film-ended">
                  <Ionicons name="checkmark-done-outline" size={28} color={colors.me} />
                  <Text style={styles.overlayTitle}>{t('filmEndTitle')}</Text>
                  <Text style={styles.overlayText}>{t('filmEndText', { filmed, total })}</Text>
                  <Button
                    label={t('filmReplay')}
                    icon="refresh"
                    onPress={() => void goTo(0)}
                    testID="film-replay"
                    style={{ alignSelf: 'stretch', marginTop: 10 }}
                  />
                  <Button
                    label={t('filmExportOpen')}
                    icon="download-outline"
                    variant="secondary"
                    onPress={() => setExportOpen(true)}
                    testID="film-ended-export"
                    style={{ alignSelf: 'stretch', marginTop: 8 }}
                  />
                </View>
              ) : null}
            </View>

            <View style={styles.captionBox} testID="film-caption">
              {current ? (
                <Text style={styles.caption}>
                  {t('clipCaption', {
                    day: current.dayNumber,
                    total,
                    date: formatDay(current.day, lang),
                  })}
                </Text>
              ) : null}
              <Text style={styles.subline}>{title}</Text>
              {gapBefore > 0 && !failed ? (
                <Text style={styles.gap} testID="film-gap-note">
                  {gapBefore === 1 ? t('filmGapOne') : t('filmGapMany', { n: gapBefore })}
                </Text>
              ) : null}
            </View>

            <View style={styles.progressRow}>
              <Text style={styles.progressText} testID="film-clip-progress">
                {t('filmProgressClips', { i: Math.min(index + 1, clipCount), n: clipCount })}
              </Text>
              <Text style={styles.progressText} testID="film-filmed">
                {t('clipFilmed', { n: filmed, total })}
              </Text>
            </View>
            <View style={styles.track} testID="film-progress-track">
              <View style={[styles.fill, { width: `${overallPct}%` }]} testID="film-progress-fill" />
            </View>

            <View style={styles.controls}>
              <Button
                label={toggleLabel}
                icon={toggleIcon}
                onPress={togglePlay}
                disabled={failed || (!floatUrl && !ended)}
                testID="film-toggle"
                style={{ flex: 1 }}
              />
              <Pressable
                onPress={() => void shareClip()}
                accessibilityRole="button"
                accessibilityLabel={t('filmClipShare')}
                testID="film-clip-share"
                style={({ pressed }) => [styles.sideBtn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="share-social-outline" size={21} color={colors.text} />
              </Pressable>
            </View>

            <Button
              label={t('filmExportOpen')}
              icon="download-outline"
              variant="secondary"
              onPress={() => setExportOpen(true)}
              testID="film-export-open"
              style={{ marginTop: 10 }}
            />

            {shareNote === 'error' || clipShareNote === 'error' ? (
              <Text style={styles.noteErr} testID="film-share-note">
                {t('filmShareError')}
              </Text>
            ) : clipShareNote === 'shared' ? (
              <Text style={styles.noteOk} testID="film-share-note">
                {t('filmClipShareDone')}
              </Text>
            ) : shareNote === 'shared' ? (
              <Text style={styles.noteOk} testID="film-share-note">
                {t('filmShareDone')}
              </Text>
            ) : shareNote === 'copied' ? (
              <Text style={styles.noteOk} testID="film-share-note">
                {t('filmShareCopied')}
              </Text>
            ) : (
              <Text style={styles.hint}>{t('filmShareHint')}</Text>
            )}
          </>
        )}
      </View>

      <FilmExportSheet
        visible={exportOpen}
        challenge={challenge}
        side={side}
        onClose={() => setExportOpen(false)}
      />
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
      paddingHorizontal: 12,
      paddingBottom: 6,
      gap: 4,
    },
    topTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
      textAlign: 'center',
    },
    content: {
      flex: 1,
      paddingHorizontal: 20,
      paddingBottom: 16,
    },
    videoBox: {
      flex: 1,
      minHeight: 220,
      borderRadius: radius.xl,
      overflow: 'hidden',
      backgroundColor: '#000000',
    },
    videoFill: {
      flex: 1,
    },
    video: {
      width: '100%',
      height: '100%',
    },
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 22,
      backgroundColor: 'rgba(4,5,6,0.86)',
    },
    overlayTitle: {
      color: '#FFFFFF',
      fontSize: 18,
      fontWeight: '900',
      textAlign: 'center',
      marginTop: 8,
    },
    overlayText: {
      color: 'rgba(255,255,255,0.82)',
      fontSize: 13.5,
      fontWeight: '600',
      lineHeight: 19,
      textAlign: 'center',
      marginTop: 4,
    },
    captionBox: {
      marginTop: 12,
      minHeight: 44,
    },
    caption: {
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '800',
      lineHeight: 21,
      fontVariant: ['tabular-nums'],
    },
    subline: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 2,
    },
    gap: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 4,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 10,
    },
    progressText: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surface2,
      overflow: 'hidden',
      marginTop: 7,
    },
    fill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.me,
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 14,
    },
    sideBtn: {
      width: 52,
      height: 52,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 10,
    },
    noteOk: {
      color: colors.ok,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 10,
    },
    noteErr: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 10,
    },
  });
