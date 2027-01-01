import { Platform } from 'react-native';
import { clipSize } from './clips';
import type { ClipSize } from './clips';
import { releaseMediaUrl, resolveMediaUrl } from './media';
import { filmTierDef } from './purchases';
import type { FilmTier } from './types';

export type FilmExportResult =
  | {
      ok: true;
      fileName: string;
      /** Clips that made it into the file. */
      recorded: number;
      /** Clips that could not be read or played and are missing from the file. */
      skipped: number;
    }
  | { ok: false; reason: 'unsupported' | 'cancelled' | 'empty' | 'error' };

export interface FilmExportInput {
  /** Stored video references in film order. */
  clips: { video: string }[];
  tier: FilmTier;
  /** File name without extension; the extension follows the recorded format. */
  baseName: string;
  /** Called with the 1-based clip that is currently being recorded. */
  onProgress?: (clip: number, total: number) => void;
  isCancelled?: () => boolean;
}

/** True when this browser can record a canvas stream to a video file. */
export function filmExportSupported(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof document !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

/** True when this browser can read the pixel size of a video by URL. */
export function canMeasureClips(): boolean {
  return Platform.OS === 'web' && typeof document !== 'undefined' && typeof HTMLVideoElement !== 'undefined';
}

/**
 * Reads the pixel size of one video by URL. Clips from older versions have no
 * stored size, so the export sheet measures them once before the quality check.
 * Resolves undefined when the video cannot be read.
 */
export function measureClipSize(url: string): Promise<ClipSize | undefined> {
  if (!canMeasureClips()) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    let settled = false;
    const finish = (size?: ClipSize) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Nothing to release.
      }
      resolve(size);
    };
    const timer = setTimeout(() => finish(), 8000);
    video.onloadedmetadata = () => finish(clipSize(video.videoWidth, video.videoHeight));
    video.onerror = () => finish();
    video.src = url;
  });
}

const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

/** First container the browser can record, '' for the browser default, null for none. */
function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const mime of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Try the next one.
    }
  }
  return '';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Draws the current video frame into the tier canvas, letterboxed and upscaled when needed. */
function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const w = canvas.width;
  const h = canvas.height;
  const vw = video.videoWidth || w;
  const vh = video.videoHeight || h;
  const scale = Math.min(w / vw, h / vh);
  const dw = Math.round(vw * scale);
  const dh = Math.round(vh * scale);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  try {
    ctx.drawImage(video, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
  } catch {
    // A frame that is not ready yet is skipped.
  }
}

/** Plays one clip in real time and draws it onto the canvas until it ends. */
async function recordClip(
  url: string,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  audioCtx: AudioContext | null,
  audioDest: MediaStreamAudioDestinationNode | null,
  isCancelled?: () => boolean,
): Promise<boolean> {
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  let source: MediaElementAudioSourceNode | null = null;
  let ok = false;
  let raf = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('metadata timeout')), 10000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('load failed'));
      };
    });
    if (audioCtx && audioDest) {
      try {
        source = audioCtx.createMediaElementSource(video);
        source.connect(audioDest);
        if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
      } catch {
        source = null;
      }
    }
    await new Promise<void>((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(raf);
        resolve();
      };
      video.onended = finish;
      video.onerror = finish;
      const tick = () => {
        if (finished) return;
        if (isCancelled?.()) {
          try {
            video.pause();
          } catch {
            // The element is already gone.
          }
          finish();
          return;
        }
        drawFrame(video, canvas, ctx);
        raf = requestAnimationFrame(tick);
      };
      video
        .play()
        .then(() => {
          drawFrame(video, canvas, ctx);
          raf = requestAnimationFrame(tick);
        })
        .catch(() => {
          // Sound may be blocked before the first interaction: record it muted.
          video.muted = true;
          video
            .play()
            .then(() => {
              drawFrame(video, canvas, ctx);
              raf = requestAnimationFrame(tick);
            })
            .catch(finish);
        });
    });
    ok = video.currentTime > 0 || video.ended;
  } catch {
    ok = false;
  } finally {
    try {
      video.pause();
    } catch {
      // The element is already gone.
    }
    try {
      source?.disconnect();
    } catch {
      // The audio node is already gone.
    }
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Nothing to release.
    }
  }
  return ok;
}

/**
 * Renders the film to one video file in the selected tier: every clip plays
 * in real time onto a canvas of the tier size (letterboxed, upscaled when the
 * source is smaller) and a MediaRecorder captures canvas and clip audio.
 * Nothing leaves the device and no server is involved.
 * shortcut: real-time on-device rendering, a one-hour film takes an hour;
 * upgrade to a native encoder or a server job when one exists. Browser only,
 * other platforms get 'unsupported'.
 */
export async function exportFilm(input: FilmExportInput): Promise<FilmExportResult> {
  if (!filmExportSupported()) return { ok: false, reason: 'unsupported' };
  if (input.clips.length === 0) return { ok: false, reason: 'empty' };
  const tier = filmTierDef(input.tier);
  const mime = pickMime();
  if (mime === null) return { ok: false, reason: 'unsupported' };

  const canvas = document.createElement('canvas');
  canvas.width = tier.width;
  canvas.height = tier.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false, reason: 'error' };
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Clip audio goes into the same recording through a Web Audio destination.
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
      audioDest = audioCtx.createMediaStreamDestination();
    }
  } catch {
    audioCtx = null;
    audioDest = null;
  }

  const videoStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  const audioTrack = audioDest?.stream.getAudioTracks()[0];
  if (audioTrack) tracks.push(audioTrack);
  const stream = new MediaStream(tracks);

  const chunks: Blob[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(
      stream,
      mime
        ? { mimeType: mime, videoBitsPerSecond: tier.bitrate }
        : { videoBitsPerSecond: tier.bitrate },
    );
  } catch {
    videoStream.getTracks().forEach((track) => track.stop());
    void audioCtx?.close().catch(() => {});
    return { ok: false, reason: 'error' };
  }
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  const stopRecorder = async () => {
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
  };
  const cleanup = () => {
    videoStream.getTracks().forEach((track) => track.stop());
    try {
      void audioCtx?.close();
    } catch {
      // The audio context is already closed.
    }
  };

  recorder.start(1000);
  try {
    // Let the recorder capture a first black frame.
    await sleep(120);
    let recorded = 0;
    let skipped = 0;
    for (let i = 0; i < input.clips.length; i++) {
      if (input.isCancelled?.()) break;
      input.onProgress?.(i + 1, input.clips.length);
      const url = await resolveMediaUrl(input.clips[i].video);
      if (!url) {
        skipped += 1;
        continue;
      }
      const done = await recordClip(url, canvas, ctx, audioCtx, audioDest, input.isCancelled);
      releaseMediaUrl(input.clips[i].video, url);
      if (done) recorded += 1;
      else skipped += 1;
      if (input.isCancelled?.()) break;
    }
    if (input.isCancelled?.()) {
      await stopRecorder();
      cleanup();
      return { ok: false, reason: 'cancelled' };
    }
    if (recorded === 0) {
      await stopRecorder();
      cleanup();
      return { ok: false, reason: 'error' };
    }
    // Hold the last frame a moment so the film does not end abruptly.
    await sleep(250);
    await stopRecorder();
    const type = mime || chunks[0]?.type || 'video/webm';
    const blob = new Blob(chunks, { type });
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const fileName = `${input.baseName}.${ext}`;
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(downloadUrl);
      } catch {
        // already gone
      }
    }, 5000);
    cleanup();
    return { ok: true, fileName, recorded, skipped };
  } catch {
    try {
      await stopRecorder();
    } catch {
      // Recorder already stopped.
    }
    cleanup();
    return { ok: false, reason: 'error' };
  }
}
