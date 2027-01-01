import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { clipSize, clipDurationVerdict } from './clips';
import { LogMedia } from './types';

export type MediaSource = 'camera' | 'library';

export type PickMediaResult =
  | { ok: true; media: LogMedia }
  | { ok: false; reason: 'cancelled' | 'permission' | 'unavailable' | 'error' };

const PHOTO_DIR = 'proof-photos';
const VIDEO_DIR = 'proof-videos';
const MAX_WEB_SIDE = 900;
const WEB_BG = '#0A0B0D';

/** Web keeps proof videos in IndexedDB (blobs) and only stores this prefix. */
const IDB_NAME = 'duell-proof-media';
const IDB_STORE = 'media';
export const IDB_PREFIX = 'idb:';

/**
 * Web has no native camera bridge in expo-image-picker. A camera button only
 * makes sense when the browser actually reports a video input device.
 */
export async function cameraAvailable(): Promise<boolean> {
  if (Platform.OS !== 'web') return true;
  try {
    // On desktop browsers the capture attribute just opens a file dialog, so a
    // dedicated camera button only makes sense on mobile browsers and when a
    // camera device actually exists.
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    if (!mobile) return false;
    const devices = await navigator.mediaDevices?.enumerateDevices?.();
    if (Array.isArray(devices) && devices.length > 0 && !devices.some((d) => d.kind === 'videoinput')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function hasIdb(): boolean {
  return Platform.OS === 'web' && typeof indexedDB !== 'undefined';
}

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb open failed'));
  });
}

async function idbPut(key: string, blob: Blob): Promise<void> {
  const db = await idbOpen();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('idb put failed'));
      tx.onabort = () => reject(tx.error ?? new Error('idb put aborted'));
    });
  } finally {
    db.close();
  }
}

async function idbGet(key: string): Promise<Blob | undefined> {
  if (!hasIdb()) return undefined;
  const db = await idbOpen();
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : undefined);
      req.onerror = () => reject(req.error ?? new Error('idb get failed'));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(key: string): Promise<void> {
  if (!hasIdb()) return;
  const db = await idbOpen();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('idb delete failed'));
      tx.onabort = () => reject(tx.error ?? new Error('idb delete aborted'));
    });
  } finally {
    db.close();
  }
}

async function idbClearStore(): Promise<void> {
  if (!hasIdb()) return;
  const db = await idbOpen();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('idb clear failed'));
      tx.onabort = () => reject(tx.error ?? new Error('idb clear aborted'));
    });
  } finally {
    db.close();
  }
}

function isVideoAsset(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true;
  return (asset.mimeType ?? '').startsWith('video/');
}

function revokeBlob(uri: string) {
  if (uri.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(uri);
    } catch {
      // nothing to clean up
    }
  }
}

function loadBrowserImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

/**
 * On web the picker returns a temporary blob URL. It dies with the page, so
 * a proof photo is redrawn small on a canvas and stored as a JPEG data URL.
 */
async function persistPhotoOnWeb(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const src = asset.uri;
  try {
    const img = await loadBrowserImage(src);
    const w0 = img.naturalWidth || asset.width || 1;
    const h0 = img.naturalHeight || asset.height || 1;
    const scale = Math.min(1, MAX_WEB_SIDE / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.fillStyle = WEB_BG;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    revokeBlob(src);
  }
}

/**
 * Proof videos are far too large for local storage, so web saves the blob in
 * IndexedDB and the entry only keeps a small `idb:` reference.
 */
async function persistVideoOnWeb(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const src = asset.uri;
  try {
    const webFile = (asset as { file?: Blob }).file;
    const blob = webFile ?? (await (await fetch(src)).blob());
    const key = `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await idbPut(key, blob);
    return IDB_PREFIX + key;
  } finally {
    revokeBlob(src);
  }
}

/** Copies the picked photo from the cache into the app's document folder. */
async function persistPhotoOnNative(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const dir = new Directory(Paths.document, PHOTO_DIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const mime = asset.mimeType ?? '';
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const name = `proof-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const dest = new File(dir, name);
  await new File(asset.uri).copy(dest);
  return dest.uri;
}

function videoExtension(mime: string | undefined, fileName: string | undefined): string {
  const m = (mime ?? '').toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('quicktime')) return 'mov';
  if (m.includes('3gpp')) return '3gp';
  const fromName = fileName?.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
  return fromName ?? 'mp4';
}

/** Copies a recorded or picked video into the app's document folder. */
async function persistVideoOnNative(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const dir = new Directory(Paths.document, VIDEO_DIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const ext = videoExtension(asset.mimeType ?? undefined, asset.fileName ?? undefined);
  const name = `proof-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const dest = new File(dir, name);
  await new File(asset.uri).copy(dest);
  return dest.uri;
}

function permissionDenied(result: ImagePicker.ImagePickerResult): boolean {
  return result.canceled || !result.assets || result.assets.length === 0;
}

async function runPicker(source: MediaSource): Promise<PickMediaResult> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images', 'videos'],
    allowsEditing: false,
    quality: 0.65,
    videoMaxDuration: 90,
  };

  const launchLibrary = () => ImagePicker.launchImageLibraryAsync(options);
  const launchCamera = () => ImagePicker.launchCameraAsync(options);

  let result: ImagePicker.ImagePickerResult;

  if (source === 'camera') {
    if (Platform.OS === 'web') {
      // No native camera on web: fall back to the file picker (photo or video).
      if (!(await cameraAvailable())) {
        result = await launchLibrary();
      } else {
        try {
          result = await launchCamera();
        } catch {
          result = await launchLibrary();
        }
      }
    } else {
      const cameraPerm = await ImagePicker.requestCameraPermissionsAsync();
      if (!cameraPerm.granted) return { ok: false, reason: 'permission' };
      try {
        result = await launchCamera();
      } catch {
        // No camera (for example a simulator): fall back to the gallery.
        const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!libPerm.granted) return { ok: false, reason: 'permission' };
        try {
          result = await launchLibrary();
        } catch {
          return { ok: false, reason: 'unavailable' };
        }
      }
    }
  } else {
    if (Platform.OS !== 'web') {
      const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!libPerm.granted) return { ok: false, reason: 'permission' };
    }
    try {
      result = await launchLibrary();
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
  }

  if (permissionDenied(result)) return { ok: false, reason: 'cancelled' };
  const asset = result.assets?.[0];
  if (!asset) return { ok: false, reason: 'cancelled' };

  try {
    const video = isVideoAsset(asset);
    if (Platform.OS === 'web') {
      return video
        ? { ok: true, media: { video: await persistVideoOnWeb(asset) } }
        : { ok: true, media: { photo: await persistPhotoOnWeb(asset) } };
    }
    return video
      ? { ok: true, media: { video: await persistVideoOnNative(asset) } }
      : { ok: true, media: { photo: await persistPhotoOnNative(asset) } };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Lets the user pick or record a proof photo or video. Stored locally only. */
export async function pickMedia(source: MediaSource): Promise<PickMediaResult> {
  try {
    return await runPicker(source);
  } catch {
    return { ok: false, reason: 'error' };
  }
}

async function removeRef(ref: string | undefined): Promise<void> {
  if (!ref) return;
  if (Platform.OS === 'web') {
    if (ref.startsWith(IDB_PREFIX) && hasIdb()) {
      try {
        await idbDelete(ref.slice(IDB_PREFIX.length));
      } catch {
        // Best effort only.
      }
    }
    return;
  }
  try {
    for (const dirName of [PHOTO_DIR, VIDEO_DIR]) {
      const dir = new Directory(Paths.document, dirName);
      if (ref.startsWith(dir.uri)) {
        const file = new File(ref);
        if (file.exists) file.delete();
      }
    }
  } catch {
    // Best effort only; a leftover file does not break the app.
  }
}

/** Removes the local files or blobs of a proof. Data URLs on web need nothing. */
export async function removeMedia(media: LogMedia | undefined): Promise<void> {
  if (!media) return;
  await removeRef(media.photo);
  await removeRef(media.video);
}

export async function clearStoredMedia(): Promise<void> {
  if (Platform.OS === 'web') {
    if (hasIdb()) {
      try {
        await idbClearStore();
      } catch {
        // Best effort only.
      }
    }
    return;
  }
  try {
    for (const dirName of [PHOTO_DIR, VIDEO_DIR]) {
      const dir = new Directory(Paths.document, dirName);
      if (dir.exists) dir.delete();
    }
  } catch {
    // Best effort only.
  }
}

/**
 * Turns a stored media reference into something an Image or video player can
 * load. Web video references in IndexedDB become temporary blob URLs.
 */
export async function resolveMediaUrl(ref: string | undefined): Promise<string | undefined> {
  if (!ref) return undefined;
  if (!ref.startsWith(IDB_PREFIX)) return ref;
  try {
    const blob = await idbGet(ref.slice(IDB_PREFIX.length));
    return blob ? URL.createObjectURL(blob) : undefined;
  } catch {
    return undefined;
  }
}

/** Revokes a temporary URL created by resolveMediaUrl. Other URLs pass through. */
export function releaseMediaUrl(ref: string | undefined, url: string | undefined): void {
  if (!ref || !url || url === ref) return;
  revokeBlob(url);
}

type ClipReason = 'cancelled' | 'permission' | 'unavailable' | 'error' | 'not-video' | 'too-long' | 'unreadable';

/** A clip that is previewed but not saved yet. */
export interface ClipDraft {
  /** Temporary preview URI, valid until the draft is discarded. */
  uri: string;
  durationMs?: number;
  /** Pixel size of the video, used to warn about upscaling in the film export. */
  width?: number;
  height?: number;
  fileName?: string;
  mimeType?: string;
  /** True when it comes from the in-app camera. */
  recorded: boolean;
}

export type PickClipResult =
  | { ok: true; draft: ClipDraft }
  | { ok: false; reason: ClipReason };

function videoExtFromMime(mime: string | undefined): string {
  const m = (mime ?? '').toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('quicktime')) return 'mov';
  if (m.includes('3gpp')) return '3gp';
  return 'mp4';
}

/**
 * Web picker durations are not reliable, so the browser measures the file
 * itself: length and pixel size from the video metadata.
 */
export function measureWebVideo(uri: string): Promise<{
  durationMs?: number;
  width?: number;
  height?: number;
}> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve({});
      return;
    }
    const video = document.createElement('video');
    let done = false;
    const finish = (meta: { durationMs?: number; width?: number; height?: number }) => {
      if (done) return;
      done = true;
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // nothing to release
      }
      resolve(meta);
    };
    const timer = setTimeout(() => finish({}), 5000);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      const seconds = video.duration;
      finish({
        durationMs:
          typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
            ? seconds * 1000
            : undefined,
        width: video.videoWidth,
        height: video.videoHeight,
      });
    };
    video.onerror = () => {
      clearTimeout(timer);
      finish({});
    };
    video.src = uri;
  });
}

/** True for phone and tablet browsers. Used to offer the device camera fallback. */
export function isMobileBrowser(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/** True when the page runs inside an iframe, which may block the camera. */
export function inEmbeddedFrame(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Best video container the browser can record with MediaRecorder, or an empty string. */
export function pickWebRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

/**
 * Picks a video from the gallery as daily clip and checks the 10 second limit
 * before anything is saved. Too long or unreadable videos are rejected.
 */
export async function pickClipFromLibrary(): Promise<PickClipResult> {
  try {
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return { ok: false, reason: 'permission' };
    }
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        quality: 0.65,
        videoMaxDuration: 10,
      });
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { ok: false, reason: 'cancelled' };
    }
    const asset = result.assets[0];
    if (!isVideoAsset(asset)) return { ok: false, reason: 'not-video' };
    const measured = Platform.OS === 'web' ? await measureWebVideo(asset.uri) : null;
    const durationMs = measured
      ? measured.durationMs
      : typeof asset.duration === 'number' && asset.duration > 0
        ? asset.duration
        : undefined;
    const verdict = clipDurationVerdict(durationMs);
    if (verdict === 'too-long') {
      revokeBlob(asset.uri);
      return { ok: false, reason: 'too-long' };
    }
    if (verdict === 'unknown') {
      revokeBlob(asset.uri);
      return { ok: false, reason: 'unreadable' };
    }
    const size = measured
      ? clipSize(measured.width, measured.height)
      : clipSize(asset.width, asset.height);
    return {
      ok: true,
      draft: {
        uri: asset.uri,
        durationMs,
        width: size?.width,
        height: size?.height,
        fileName: asset.fileName ?? undefined,
        mimeType: asset.mimeType ?? undefined,
        recorded: false,
      },
    };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * Turns a video file from a web file input into a clip draft. Used for the
 * phone camera capture fallback. Same 10 second limit as the gallery picker.
 */
export async function clipFromFile(file: Blob & { name?: string }): Promise<PickClipResult> {
  try {
    // Some phone browsers leave the MIME type of a camera capture empty.
    const mime = (file.type ?? '').toLowerCase();
    const name = file.name ?? '';
    const looksVideo =
      mime.startsWith('video/') || (mime === '' && /\.(mp4|m4v|mov|webm|3gp|mkv)$/i.test(name));
    if (!looksVideo) return { ok: false, reason: 'not-video' };
    const uri = URL.createObjectURL(file);
    const measured = await measureWebVideo(uri);
    const verdict = clipDurationVerdict(measured.durationMs);
    if (verdict === 'too-long') {
      revokeBlob(uri);
      return { ok: false, reason: 'too-long' };
    }
    if (verdict === 'unknown') {
      revokeBlob(uri);
      return { ok: false, reason: 'unreadable' };
    }
    const size = clipSize(measured.width, measured.height);
    return {
      ok: true,
      draft: {
        uri,
        durationMs: measured.durationMs,
        width: size?.width,
        height: size?.height,
        fileName: file.name?.trim() || undefined,
        mimeType: file.type || undefined,
        recorded: false,
      },
    };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Copies a confirmed clip draft into local storage. Nothing leaves the device. */
export async function persistClipDraft(draft: ClipDraft): Promise<string | undefined> {
  try {
    if (Platform.OS === 'web') {
      const blob = await (await fetch(draft.uri)).blob();
      const ext = videoExtFromMime(blob.type || draft.mimeType);
      const key = `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      await idbPut(key, blob);
      return IDB_PREFIX + key;
    }
    const dir = new Directory(Paths.document, VIDEO_DIR);
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const ext = videoExtension(draft.mimeType, draft.fileName);
    const name = `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const dest = new File(dir, name);
    await new File(draft.uri).copy(dest);
    return dest.uri;
  } catch {
    return undefined;
  }
}

/** Frees the temporary preview file of a draft. Saved clips are not touched. */
export function discardClipDraft(draft: ClipDraft | null | undefined): void {
  if (!draft) return;
  if (Platform.OS === 'web') {
    revokeBlob(draft.uri);
    return;
  }
  try {
    const file = new File(draft.uri);
    if (file.exists) file.delete();
  } catch {
    // Cache leftovers do not break the app.
  }
}

/**
 * Lets the user pick one photo from the gallery for the premium Wrapped.
 * Stored locally (small JPEG on web, copy in the document folder on native).
 */
export async function pickWrappedPhoto(): Promise<
  { ok: true; photo: string } | { ok: false; reason: 'cancelled' | 'permission' | 'unavailable' | 'error' }
> {
  try {
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return { ok: false, reason: 'permission' };
    }
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.7,
      });
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { ok: false, reason: 'cancelled' };
    }
    const asset = result.assets[0];
    if (isVideoAsset(asset)) return { ok: false, reason: 'error' };
    const photo =
      Platform.OS === 'web'
        ? await persistPhotoOnWeb(asset)
        : await persistPhotoOnNative(asset);
    return { ok: true, photo };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * Shares one clip: web downloads the video file, native opens the share sheet
 * with the local file. Returns false when sharing is not possible.
 */
export async function shareClipVideo(ref: string | undefined, baseName: string): Promise<boolean> {
  if (!ref) return false;
  if (Platform.OS === 'web') {
    const url = await resolveMediaUrl(ref);
    if (!url) return false;
    try {
      const clean = ref.startsWith(IDB_PREFIX) ? ref.slice(ref.lastIndexOf('.') + 1) : '';
      const ext = /^[a-z0-9]{2,5}$/.test(clean) ? clean : videoExtFromMime('');
      const link = document.createElement('a');
      link.href = url;
      link.download = `${baseName}.${ext}`;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => releaseMediaUrl(ref, url), 1500);
      return true;
    } catch {
      releaseMediaUrl(ref, url);
      return false;
    }
  }
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const ext = videoExtension(undefined, ref);
    const mimeType = ext === 'mov' ? 'video/quicktime' : ext === '3gp' ? 'video/3gpp' : `video/${ext}`;
    await Sharing.shareAsync(ref, {
      mimeType,
      UTI: 'public.movie',
      dialogTitle: baseName,
    });
    return true;
  } catch {
    return false;
  }
}
