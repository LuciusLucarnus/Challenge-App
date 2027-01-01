import Ionicons from '@expo/vector-icons/Ionicons';
import { useEventListener } from 'expo';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Button, Sheet } from '@/components/ui';
import {
  CLIP_MAX_MS,
  CLIP_MAX_SECONDS,
  ClipMountError,
  ClipPermissionState,
  ClipSize,
  clipCaptureMessageKey,
  clipCaptureStatus,
  clipDayNumber,
  clipPlanDays,
  clipSize,
} from '@/lib/clips';
import { formatDay } from '@/lib/date';
import { loc, TKey } from '@/lib/i18n';
import {
  ClipDraft,
  clipFromFile,
  discardClipDraft,
  inEmbeddedFrame,
  isMobileBrowser,
  measureWebVideo,
  pickWebRecorderMime,
  PickClipResult,
} from '@/lib/media';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

/** Maps picker failures to the text shown in the sheet. */
export function clipReasonKey(reason: string): TKey {
  if (reason === 'permission') return 'mediaPermission';
  if (reason === 'unavailable') return 'mediaUnavailable';
  if (reason === 'too-long') return 'clipTooLong';
  if (reason === 'unreadable') return 'clipUnreadable';
  if (reason === 'not-video') return 'clipNotVideo';
  return 'clipPickError';
}

function clock(ms: number): string {
  const total = Math.min(CLIP_MAX_SECONDS, Math.max(0, Math.floor(ms / 1000)));
  return `0:${String(total).padStart(2, '0')}`;
}

function permState(p: { granted: boolean; status: string } | null): ClipPermissionState {
  if (!p) return 'unknown';
  if (p.granted) return 'granted';
  return p.status === 'undetermined' ? 'undetermined' : 'denied';
}

function ClipPreview({ draft, onSize }: { draft: ClipDraft; onSize: (size: ClipSize) => void }) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const player = useVideoPlayer(draft.uri, (p) => {
    p.loop = false;
  });
  // Camera recordings carry no size: read it from the loaded video track once.
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'readyToPlay' || draft.width !== undefined) return;
    try {
      const track = player.videoTrack ?? player.availableVideoTracks?.[0] ?? null;
      const size = clipSize(track?.size?.width, track?.size?.height);
      if (size) onSize(size);
    } catch {
      // Resolution is optional; the clip saves without it.
    }
  });
  return (
    <View style={styles.previewBox} testID="clip-preview">
      <VideoView
        style={styles.video}
        player={player}
        nativeControls
        contentFit="contain"
        accessibilityLabel={t('clipPreviewTitle')}
      />
    </View>
  );
}

/**
 * Camera sheet for the daily 10 second clip: live preview, visible timer and
 * progress, hard stop at 10 seconds, then a preview with retake, gallery
 * choice and confirm. Nothing is saved before confirm. On native the camera
 * runs through expo-camera; on web through getUserMedia and MediaRecorder,
 * with the gallery and the phone camera (capture) as fallback when the browser
 * or an embedding iframe blocks the camera.
 */
export function ClipCaptureSheet({
  visible,
  challenge,
  day: clipDay,
  initialDraft,
  onClose,
  onConfirm,
  onPickLibrary,
}: {
  visible: boolean;
  challenge: Challenge;
  /** Calendar day the clip belongs to (today or a missed past day). */
  day: string;
  initialDraft: ClipDraft | null;
  onClose: () => void;
  onConfirm: (draft: ClipDraft) => Promise<boolean>;
  onPickLibrary: () => Promise<PickClipResult>;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const native = Platform.OS !== 'web';
  const mobileBrowser = !native && isMobileBrowser();

  const [draft, setDraft] = useState<ClipDraft | null>(initialDraft);
  const [errorKey, setErrorKey] = useState<TKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [picking, setPicking] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const askedRef = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [mount, setMount] = useState<ClipMountError>('none');
  const [cameraKey, setCameraKey] = useState(0);
  const [webCam, setWebCam] = useState<ClipPermissionState>('undetermined');
  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const webHostRef = useRef<React.ComponentRef<typeof View>>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const captureInputRef = useRef<HTMLInputElement | null>(null);
  const webAttemptRef = useRef(0);

  const total = clipPlanDays(challenge);
  const rawDay = clipDayNumber(challenge, clipDay);
  const day = Math.max(1, Math.min(total, rawDay));
  const caption = t('clipCaption', { day, total, date: formatDay(clipDay, lang) });
  const subline = loc(challenge.title, lang);

  const camState = native ? permState(camPerm) : webCam;
  const micState = native ? permState(micPerm) : webCam;
  const status = clipCaptureStatus({
    native,
    cam: camState,
    mic: micState,
    ready: cameraReady,
    mount,
    recording,
  });
  const messageKey = clipCaptureMessageKey(status, native);
  const showNativeCamera =
    native && camState === 'granted' && micState === 'granted' && mount !== 'unavailable';
  const showWebCamera = !native && webCam === 'granted';
  const canAskAgain =
    native &&
    ((camState === 'denied' && camPerm?.canAskAgain === true) ||
      (micState === 'denied' && micPerm?.canAskAgain === true));

  // The parent remounts this sheet on every open, so the state above starts
  // fresh each time (draft preview, timer, recording and errors).

  // Ask for camera and microphone once per open, one after the other. The
  // chain is not cancelled when the camera permission updates the hooks,
  // otherwise the microphone prompt would be skipped.
  useEffect(() => {
    if (!visible || !native || draft) return;
    if (!camPerm || !micPerm || askedRef.current) return;
    if (camPerm.granted && micPerm.granted) return;
    askedRef.current = true;
    (async () => {
      const cam = camPerm.granted ? camPerm : await requestCamPerm();
      if (!cam.granted) return;
      if (!micPerm.granted) await requestMicPerm();
    })();
  }, [visible, native, draft, camPerm, micPerm, requestCamPerm, requestMicPerm]);

  // A granted camera that never reports ready (missing hardware, stuck
  // driver) ends in the unavailable state with a retry and the gallery.
  useEffect(() => {
    if (!visible || !native || status !== 'starting' || mount !== 'none') return;
    const timer = setTimeout(() => setMount('unavailable'), 8000);
    return () => clearTimeout(timer);
  }, [visible, native, status, mount]);

  // Put the running web stream into the preview box as soon as both exist.
  useEffect(() => {
    if (native) return;
    const host = webHostRef.current as unknown as HTMLDivElement | null;
    const stream = streamRef.current;
    if (!host || !stream) return;
    let el = videoElRef.current;
    if (!el) {
      el = document.createElement('video');
      el.autoplay = true;
      el.muted = true;
      el.playsInline = true;
      el.setAttribute('playsinline', '');
      el.style.width = '100%';
      el.style.height = '100%';
      el.style.objectFit = 'cover';
      el.style.backgroundColor = '#000000';
      videoElRef.current = el;
    }
    if (el.srcObject !== stream) el.srcObject = stream;
    if (el.parentNode !== host) host.appendChild(el);
    void el.play?.().catch(() => {});
  }, [native, webCam, cameraReady, status]);

  const clearTick = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  const stopActiveRecording = () => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    if (native) {
      try {
        cameraRef.current?.stopRecording();
      } catch {
        // The camera may already be gone.
      }
      return;
    }
    try {
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') rec.stop();
    } catch {
      // The recorder may already be gone.
    }
  };

  const startTimer = () => {
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    clearTick();
    // Own timer besides the camera events: stops at exactly 10 seconds.
    tickRef.current = setInterval(() => {
      const ms = Date.now() - startedAtRef.current;
      setElapsedMs(Math.min(CLIP_MAX_MS, ms));
      if (ms >= CLIP_MAX_MS) stopActiveRecording();
    }, 100);
  };

  // Stops the camera and recorder; keeps the preview element cleanup separate
  // so a finished recording can release the camera before the draft shows.
  const releaseWebCamera = () => {
    if (native) return;
    webAttemptRef.current += 1;
    try {
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        rec.onstop = null;
        rec.stop();
      }
    } catch {
      // The recorder may already be gone.
    }
    recorderRef.current = null;
    clearTick();
    recordingRef.current = false;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    const el = videoElRef.current;
    videoElRef.current = null;
    if (el) {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // The element may already be detached.
      }
    }
  };

  const stopEverything = () => {
    clearTick();
    recordingRef.current = false;
    webAttemptRef.current += 1;
    if (native) {
      try {
        cameraRef.current?.stopRecording();
      } catch {
        // The camera may already be gone.
      }
      return;
    }
    releaseWebCamera();
    setCameraReady(false);
    setWebCam('undetermined');
  };

  // One teardown for closing and unmounting the sheet.
  const teardownRef = useRef<() => void>(() => {});
  useEffect(() => {
    teardownRef.current = stopEverything;
  });
  useEffect(() => () => teardownRef.current(), []);

  const close = () => {
    stopEverything();
    setRecording(false);
    setElapsedMs(0);
    if (draft) discardClipDraft(draft);
    setDraft(null);
    setErrorKey(null);
    setDiscardOpen(false);
    onClose();
  };

  const requestClose = () => {
    if (busy) return;
    if (draft) {
      setDiscardOpen(true);
      return;
    }
    close();
  };

  // --- Native camera -------------------------------------------------------

  const askNativePermissions = async () => {
    setErrorKey(null);
    const cam = camPerm?.granted ? camPerm : await requestCamPerm();
    if (!cam.granted) return;
    if (!micPerm?.granted) await requestMicPerm();
  };

  const startNativeRecording = async () => {
    if (!cameraRef.current || recordingRef.current || status !== 'ready') return;
    setErrorKey(null);
    recordingRef.current = true;
    setRecording(true);
    startTimer();
    try {
      const video = await cameraRef.current.recordAsync({
        maxDuration: CLIP_MAX_SECONDS,
        progressUpdateInterval: 0.1,
      });
      clearTick();
      recordingRef.current = false;
      setRecording(false);
      setElapsedMs(0);
      if (!video?.uri) {
        setErrorKey('clipCameraError');
        return;
      }
      const ext = /\.([a-z0-9]{2,5})(?:$|\?)/i.exec(video.uri)?.[1]?.toLowerCase();
      const mimeType =
        ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';
      setDraft({
        uri: video.uri,
        durationMs: Math.min(CLIP_MAX_MS, Date.now() - startedAtRef.current),
        mimeType,
        fileName: `clip.${ext ?? 'mp4'}`,
        recorded: true,
      });
    } catch {
      clearTick();
      recordingRef.current = false;
      setRecording(false);
      setElapsedMs(0);
      setErrorKey('clipCameraError');
    }
  };

  // --- Web camera ----------------------------------------------------------

  const finishWebRecording = (mimeType: string) => {
    clearTick();
    recordingRef.current = false;
    recorderRef.current = null;
    setRecording(false);
    setElapsedMs(0);
    const chunks = chunksRef.current;
    chunksRef.current = [];
    const durationMs = Math.min(CLIP_MAX_MS, Math.max(0, Date.now() - startedAtRef.current));
    // Read the stream size from the preview before the camera is released.
    const streamEl = videoElRef.current;
    const size = clipSize(streamEl?.videoWidth, streamEl?.videoHeight);
    releaseWebCamera();
    setCameraReady(false);
    setWebCam('undetermined');
    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    if (blob.size === 0) {
      setErrorKey('clipCameraError');
      return;
    }
    const type = blob.type || mimeType || 'video/webm';
    const uri = URL.createObjectURL(blob);
    setDraft({
      uri,
      durationMs,
      width: size?.width,
      height: size?.height,
      mimeType: type,
      fileName: `clip.${type.includes('mp4') ? 'mp4' : 'webm'}`,
      recorded: true,
    });
    if (!size) {
      // Some browsers report no stream size; measure the recorded file once.
      void measureWebVideo(uri).then((measured) => {
        const measuredSize = clipSize(measured.width, measured.height);
        if (!measuredSize) return;
        setDraft((d) =>
          d && d.uri === uri && d.width === undefined
            ? { ...d, width: measuredSize.width, height: measuredSize.height }
            : d,
        );
      });
    }
  };

  const startWebCamera = async () => {
    if (native) return;
    setErrorKey(null);
    setMount('none');
    setCameraReady(false);
    setWebCam('unknown');
    webAttemptRef.current += 1;
    const attempt = webAttemptRef.current;
    const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!devices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setWebCam('undetermined');
      setMount('unavailable');
      return;
    }
    let stream: MediaStream | null = null;
    try {
      try {
        stream = await devices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        // A device without a microphone can still record a silent clip.
        if (name === 'NotFoundError' || name === 'NotReadableError') {
          stream = await devices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        } else {
          throw err;
        }
      }
    } catch (err) {
      if (attempt !== webAttemptRef.current) return;
      const name = (err as { name?: string } | null)?.name ?? '';
      setWebCam('undetermined');
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setMount(inEmbeddedFrame() ? 'blocked' : 'denied');
      } else {
        setMount('unavailable');
      }
      return;
    }
    // A draft was picked or the sheet closed while the camera was starting.
    if (attempt !== webAttemptRef.current) {
      stream?.getTracks().forEach((track) => track.stop());
      return;
    }
    if (!stream) {
      setWebCam('undetermined');
      setMount('unavailable');
      return;
    }
    streamRef.current = stream;
    setWebCam('granted');
    setCameraReady(true);
  };

  const startWebRecording = () => {
    const stream = streamRef.current;
    if (native || !stream || recordingRef.current) return;
    setErrorKey(null);
    const mime = pickWebRecorderMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch {
      setErrorKey('clipCameraError');
      return;
    }
    chunksRef.current = [];
    rec.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    rec.onstop = () => finishWebRecording(rec.mimeType || mime || 'video/webm');
    rec.onerror = () => {
      clearTick();
      recordingRef.current = false;
      recorderRef.current = null;
      setRecording(false);
      setElapsedMs(0);
      setErrorKey('clipCameraError');
    };
    recorderRef.current = rec;
    recordingRef.current = true;
    setRecording(true);
    startTimer();
    try {
      rec.start(250);
    } catch {
      clearTick();
      recordingRef.current = false;
      recorderRef.current = null;
      setRecording(false);
      setElapsedMs(0);
      setErrorKey('clipCameraError');
    }
  };

  const toggleRecording = () => {
    if (recording) {
      stopActiveRecording();
      return;
    }
    if (status !== 'ready') return;
    if (native) void startNativeRecording();
    else startWebRecording();
  };

  const retryCamera = () => {
    setErrorKey(null);
    if (native) {
      setMount('none');
      setCameraReady(false);
      setCameraKey((k) => k + 1);
    } else {
      void startWebCamera();
    }
  };

  // --- Picking and saving --------------------------------------------------

  const retake = () => {
    setErrorKey(null);
    setElapsedMs(0);
    if (draft) discardClipDraft(draft);
    setDraft(null);
    if (native) {
      setCameraReady(false);
    } else {
      void startWebCamera();
    }
  };

  const pickMore = async () => {
    if (picking || busy) return;
    setErrorKey(null);
    setPicking(true);
    const res = await onPickLibrary();
    setPicking(false);
    if (!res.ok) {
      if (res.reason !== 'cancelled') setErrorKey(clipReasonKey(res.reason));
      return;
    }
    if (!native) {
      releaseWebCamera();
      setCameraReady(false);
      setWebCam('undetermined');
    }
    if (draft) discardClipDraft(draft);
    setDraft(res.draft);
  };

  const pickCapturedFile = async (file: File) => {
    if (picking || busy) return;
    setErrorKey(null);
    setPicking(true);
    const res = await clipFromFile(file);
    setPicking(false);
    if (!res.ok) {
      setErrorKey(clipReasonKey(res.reason));
      return;
    }
    if (draft) discardClipDraft(draft);
    setDraft(res.draft);
  };

  const handleSize = (size: ClipSize) => {
    setDraft((d) => (d && d.width === undefined ? { ...d, width: size.width, height: size.height } : d));
  };

  const handleConfirm = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setErrorKey(null);
    const ok = await onConfirm(draft);
    setBusy(false);
    if (!ok) {
      setErrorKey('clipSaveError');
      return;
    }
    setDraft(null);
    onClose();
  };

  const pct = Math.min(100, (elapsedMs / CLIP_MAX_MS) * 100);
  const full = elapsedMs >= CLIP_MAX_MS;

  const placeholderKey: TKey =
    status === 'checking'
      ? 'clipCameraChecking'
      : status === 'ask'
        ? native
          ? 'clipCameraAsk'
          : 'clipWebHint'
        : messageKey ?? 'clipCameraUnavailable';
  const placeholderTestId = messageKey
    ? native
      ? `clip-camera-${status}`
      : `clip-web-${status}`
    : native
      ? 'clip-camera-ask'
      : 'clip-web-hint';
  const cameraActionPrimary = status === 'ask' || (status === 'denied' && canAskAgain);

  const captureFallback =
    mobileBrowser && !draft ? (
      <>
        <Button
          label={t('clipDeviceCamera')}
          icon="camera-outline"
          variant="secondary"
          onPress={() => captureInputRef.current?.click()}
          disabled={picking || busy || recording}
          testID="clip-web-capture"
        />
        <input
          ref={captureInputRef}
          type="file"
          accept="video/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void pickCapturedFile(file);
          }}
        />
      </>
    ) : null;

  return (
    <Sheet
      visible={visible}
      onClose={requestClose}
      title={draft ? t('clipPreviewTitle') : t('clipCaptureTitle')}
    >
      <View testID="clip-capture-sheet">
        {draft ? (
          <>
            <ClipPreview draft={draft} onSize={handleSize} />
            <View style={styles.captionBox} testID="clip-caption">
              <Text style={styles.caption}>{caption}</Text>
              <Text style={styles.subline}>{subline}</Text>
            </View>
            <Text style={styles.hint}>
              {draft.durationMs ? `${clock(draft.durationMs)} / 0:10` : t('clipCaptureHint')}
            </Text>
          </>
        ) : !native && showWebCamera ? (
          <View style={styles.cameraBox}>
            <View ref={webHostRef} style={styles.camera} testID="clip-web-preview" />
            <View style={styles.timerChip} testID="clip-timer">
              <Text style={styles.timerText}>{clock(elapsedMs)} / 0:10</Text>
            </View>
            {recording && full ? (
              <View style={styles.limitChip} testID="clip-limit">
                <Text style={styles.limitText}>{t('clipCaptureLimit')}</Text>
              </View>
            ) : null}
          </View>
        ) : showNativeCamera && visible ? (
          <View style={styles.cameraBox}>
            <CameraView
              key={cameraKey}
              ref={cameraRef}
              style={styles.camera}
              facing="back"
              mode="video"
              active={visible}
              onCameraReady={() => setCameraReady(true)}
              onMountError={() => {
                setCameraReady(false);
                setMount('unavailable');
              }}
              onRecordingProgress={(e) => {
                if (!recordingRef.current) return;
                const byTimer = Date.now() - startedAtRef.current;
                const byEvent = typeof e.duration === 'number' ? e.duration * 1000 : 0;
                setElapsedMs(Math.min(CLIP_MAX_MS, Math.max(byTimer, byEvent)));
              }}
            />
            {!cameraReady ? (
              <View style={styles.cameraCover}>
                <ActivityIndicator color={colors.me} />
              </View>
            ) : null}
            <View style={styles.timerChip} testID="clip-timer">
              <Text style={styles.timerText}>{clock(elapsedMs)} / 0:10</Text>
            </View>
            {recording && full ? (
              <View style={styles.limitChip} testID="clip-limit">
                <Text style={styles.limitText}>{t('clipCaptureLimit')}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.placeholder} testID={placeholderTestId}>
            {status === 'checking' ? (
              <ActivityIndicator color={colors.me} />
            ) : (
              <Ionicons
                name={messageKey ? 'videocam-off-outline' : 'videocam-outline'}
                size={30}
                color={colors.muted}
              />
            )}
            <Text style={styles.placeholderText}>{t(placeholderKey)}</Text>
          </View>
        )}

        {errorKey ? (
          <View style={styles.errorBox} testID="clip-error">
            <Ionicons name="alert-circle" size={17} color={colors.danger} />
            <Text style={styles.errorText}>{t(errorKey)}</Text>
          </View>
        ) : null}

        {draft ? (
          <View style={styles.actions}>
            <Button
              label={t('clipConfirm')}
              icon="checkmark"
              onPress={() => void handleConfirm()}
              disabled={busy}
              testID="clip-confirm"
            />
            <Button
              label={t('clipOtherVideo')}
              icon="images-outline"
              variant="secondary"
              onPress={() => void pickMore()}
              disabled={busy || picking}
              testID="clip-other-video"
            />
            <Button
              label={t('clipRetake')}
              icon="refresh-outline"
              variant="ghost"
              onPress={retake}
              disabled={busy}
              testID="clip-retake"
            />
          </View>
        ) : status === 'ready' || status === 'recording' || status === 'starting' ? (
          <View style={styles.actions}>
            <View style={styles.recordRow}>
              <Pressable
                onPress={toggleRecording}
                disabled={status !== 'ready' && status !== 'recording'}
                accessibilityRole="button"
                accessibilityLabel={recording ? t('clipCaptureStop') : t('clipCaptureStart')}
                accessibilityState={{ disabled: status !== 'ready' && status !== 'recording' }}
                testID={recording ? 'clip-stop' : 'clip-record'}
                style={({ pressed }) => [
                  styles.recordBtn,
                  recording && { backgroundColor: colors.danger },
                  status === 'starting' ? { opacity: 0.55 } : pressed ? { opacity: 0.8 } : null,
                ]}
              >
                <Ionicons
                  name={recording ? 'square' : 'videocam'}
                  size={recording ? 26 : 30}
                  color={colors.meText}
                />
              </Pressable>
              <Text style={styles.recordLabel}>
                {recording
                  ? t('clipRecording')
                  : status === 'starting'
                    ? t('clipCameraStarting')
                    : t('clipCaptureStart')}
              </Text>
            </View>
            <View style={styles.track} testID="clip-progress-track">
              <View
                style={[
                  styles.fill,
                  recording ? { backgroundColor: colors.danger } : null,
                  { width: `${pct}%` },
                ]}
              />
            </View>
            <Text style={styles.hint}>{t('clipCaptureHint')}</Text>
            <Button
              label={t('clipChooseCta')}
              icon="images-outline"
              variant="secondary"
              onPress={() => void pickMore()}
              disabled={recording || picking}
              testID="clip-sheet-library"
            />
          </View>
        ) : (
          <View style={styles.actions}>
            {status === 'ask' && native ? (
              <Button
                label={t('clipCameraAllow')}
                icon="videocam"
                onPress={() => void askNativePermissions()}
                testID="clip-camera-allow"
              />
            ) : null}
            {status === 'ask' && !native ? (
              <Button
                label={t('clipCameraStart')}
                icon="videocam"
                onPress={() => void startWebCamera()}
                disabled={picking}
                testID="clip-web-start"
              />
            ) : null}
            {status === 'denied' && canAskAgain ? (
              <Button
                label={t('clipCameraAllow')}
                icon="videocam"
                onPress={() => void askNativePermissions()}
                testID="clip-camera-allow"
              />
            ) : null}
            {status === 'unavailable' ? (
              <Button
                label={t('clipCameraRetry')}
                icon="refresh-outline"
                variant="secondary"
                onPress={retryCamera}
                disabled={picking}
                testID="clip-camera-retry"
              />
            ) : null}
            <Button
              label={t('clipChooseCta')}
              icon="images-outline"
              variant={cameraActionPrimary ? 'secondary' : 'primary'}
              onPress={() => void pickMore()}
              disabled={picking}
              testID="clip-sheet-library"
            />
            {captureFallback}
            <Text style={styles.hint}>{t('clipCaptureHint')}</Text>
          </View>
        )}
      </View>

      <ConfirmSheet
        visible={discardOpen}
        title={t('clipDiscardTitle')}
        body={t('clipDiscardBody')}
        confirmLabel={t('clipDiscardCta')}
        destructive
        onClose={() => setDiscardOpen(false)}
        onConfirm={close}
      />
    </Sheet>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    cameraBox: {
      width: '100%',
      aspectRatio: 1,
      maxHeight: 300,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: '#000000',
      marginBottom: 12,
    },
    camera: {
      flex: 1,
    },
    cameraCover: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    timerChip: {
      position: 'absolute',
      top: 12,
      alignSelf: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    timerText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    limitChip: {
      position: 'absolute',
      bottom: 12,
      alignSelf: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(0,0,0,0.72)',
    },
    limitText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    placeholder: {
      width: '100%',
      minHeight: 170,
      borderRadius: radius.lg,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingVertical: 24,
      gap: 12,
      marginBottom: 12,
    },
    placeholderText: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600',
      textAlign: 'center',
    },
    previewBox: {
      width: '100%',
      aspectRatio: 1,
      maxHeight: 300,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: '#000000',
    },
    video: {
      width: '100%',
      height: '100%',
    },
    captionBox: {
      marginTop: 12,
      paddingHorizontal: 2,
    },
    caption: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
      lineHeight: 21,
    },
    subline: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 2,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 10,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
    },
    actions: {
      marginTop: 14,
      gap: 8,
    },
    recordRow: {
      alignItems: 'center',
      gap: 8,
      marginBottom: 6,
    },
    recordBtn: {
      width: 76,
      height: 76,
      borderRadius: 38,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.me,
    },
    recordLabel: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surface2,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.me,
    },
  });
