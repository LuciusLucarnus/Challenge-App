import { addDays, dayKey, daysBetween, parseDay, todayKey } from './date';
import { ME, rivalsOf } from './players';
import { filmTierDef } from './purchases';
import type { Challenge, FilmTier, Lang, Log, Side } from './types';

/** Hard limit for one daily clip. */
export const CLIP_MAX_SECONDS = 10;
export const CLIP_MAX_MS = CLIP_MAX_SECONDS * 1000;

/** True for a real calendar day in the form YYYY-MM-DD. */
export function isValidDayKey(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return dayKey(parseDay(day)) === day;
}

/** ok: within the limit, too-long: over 10 seconds, unknown: no usable duration. */
export type ClipDurationVerdict = 'ok' | 'too-long' | 'unknown';

export function clipDurationVerdict(durationMs: number | null | undefined): ClipDurationVerdict {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) {
    return 'unknown';
  }
  return durationMs <= CLIP_MAX_MS ? 'ok' : 'too-long';
}

/** Next 1 January that is today or later. */
export function nextJanuaryFirst(today: string): string {
  const year = Number(today.slice(0, 4));
  const jan1 = `${String(year).padStart(4, '0')}-01-01`;
  return today <= jan1 ? jan1 : `${year + 1}-01-01`;
}

/** Clip days count as tracker entries in the template while the hook is on and the tracker adds up. */
export function usesClipTracker(c: Challenge): boolean {
  return c.dailyClip === true && c.clipCounts === true && c.tracking === 'sum';
}

/** True for logs that count toward the tracker statistics of this challenge. */
export function countsAsTrackerLog(c: Challenge, log: Log): boolean {
  return !log.clip || usesClipTracker(c);
}

/**
 * Applies the daily clip switch. The template flag clipCounts stays saved
 * while the hook is off, so switching it on again restores "every clip
 * counts as one day".
 */
export function withDailyClipSwitch(c: Challenge, on: boolean): Challenge {
  if (on) return c.dailyClip ? c : { ...c, dailyClip: true };
  if (!c.dailyClip) return c;
  const next = { ...c };
  delete next.dailyClip;
  return next;
}

/** Days in the clip plan: day 1 is startDate, the last clip day is endDate - 1. */
export function clipPlanDays(c: Challenge): number {
  return Math.max(1, daysBetween(c.startDate, c.endDate));
}

/** 1-based day number of a calendar day inside the challenge. */
export function clipDayNumber(c: Challenge, day: string): number {
  return daysBetween(c.startDate, day) + 1;
}

/** Last calendar day of the clip plan. */
export function lastClipDay(c: Challenge): string {
  return addDays(c.startDate, clipPlanDays(c) - 1);
}

/** All clips of a player, oldest first. One clip per day; the later entry wins. */
export function clipLogsOf(c: Challenge, side: Side): Log[] {
  const byDay = new Map<string, Log>();
  for (const log of c.logs) {
    if (log.side !== side || log.clip !== true) continue;
    byDay.set(log.day, log);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export function clipForDay(c: Challenge, side: Side, day: string): Log | undefined {
  let found: Log | undefined;
  for (const log of c.logs) {
    if (log.side === side && log.clip === true && log.day === day) found = log;
  }
  return found;
}

export type ClipDayState =
  | { phase: 'before'; total: number; daysUntil: number; startsOn: string }
  | { phase: 'open'; day: number; total: number; todayLog?: Log }
  | { phase: 'complete'; total: number };

/** Today's state in the clip plan of one player. Dates are calendar days. */
export function clipDayState(c: Challenge, side: Side, today = todayKey()): ClipDayState {
  const total = clipPlanDays(c);
  if (today < c.startDate) {
    return {
      phase: 'before',
      total,
      daysUntil: Math.max(1, daysBetween(today, c.startDate)),
      startsOn: c.startDate,
    };
  }
  const day = clipDayNumber(c, today);
  if (day > total) return { phase: 'complete', total };
  const todayLog = clipForDay(c, side, today);
  return todayLog ? { phase: 'open', day, total, todayLog } : { phase: 'open', day, total };
}

/** Distinct days with a clip inside the plan. */
export function clipFilmedCount(c: Challenge, side: Side): number {
  const total = clipPlanDays(c);
  return clipLogsOf(c, side).filter((log) => {
    const n = clipDayNumber(c, log.day);
    return n >= 1 && n <= total;
  }).length;
}

/** Days before today inside the plan without a clip. Today is still open. */
export function clipGapDays(c: Challenge, side: Side, today = todayKey()): string[] {
  if (today <= c.startDate) return [];
  const filmed = new Set(clipLogsOf(c, side).map((log) => log.day));
  const yesterday = addDays(today, -1);
  const last = lastClipDay(c);
  const end = yesterday < last ? yesterday : last;
  const gaps: string[] = [];
  let guard = 0;
  for (let day = c.startDate; day <= end && guard < 4000; day = addDays(day, 1)) {
    guard += 1;
    if (!filmed.has(day)) gaps.push(day);
  }
  return gaps;
}

/**
 * Saves a clip for one calendar day of the plan for one player. `today` is the
 * day the clip belongs to, so missed past days can be made up. `now` is the
 * real current day (defaults to `today`); a day after `now` is rejected. The
 * same day replaces the existing clip and keeps its row id; another day adds a
 * clip. Invalid states leave the challenge untouched and return the same
 * object. `size` is the pixel size of the new video when it is known.
 */
export function withDailyClip(
  c: Challenge,
  side: Side,
  video: string,
  at: string,
  today: string,
  id: string,
  size?: ClipSize,
  now: string = today,
): Challenge {
  if (!c.dailyClip || c.status !== 'active' || !video) return c;
  if (!isValidDayKey(today)) return c;
  if (isValidDayKey(now) && today > now) return c;
  if (side !== ME && !rivalsOf(c).some((rival) => rival.id === side)) return c;
  if (today < c.startDate || clipDayNumber(c, today) > clipPlanDays(c)) return c;
  const dims = clipSize(size?.width, size?.height);
  const amount = usesClipTracker(c) ? 1 : undefined;
  const matching = c.logs.filter((l) => l.clip === true && l.side === side && l.day === today);
  if (matching.length > 0) {
    const keep = matching[matching.length - 1];
    const logs = c.logs
      .filter((l) => !(l.clip === true && l.side === side && l.day === today) || l.id === keep.id)
      .map((l) => {
        if (l.id !== keep.id) return l;
        const next: Log = { ...l, clip: true, video, photo: undefined, at, amount, points: undefined };
        if (dims) {
          next.clipWidth = dims.width;
          next.clipHeight = dims.height;
        } else {
          delete next.clipWidth;
          delete next.clipHeight;
        }
        return next;
      });
    return { ...c, logs };
  }
  const log: Log = {
    id,
    side,
    clip: true,
    video,
    day: today,
    at,
    ...(amount !== undefined ? { amount } : {}),
    ...(dims ? { clipWidth: dims.width, clipHeight: dims.height } : {}),
  };
  return { ...c, logs: [...c.logs, log] };
}

/**
 * Moves the start of a film that has not begun yet to `today`. The plan keeps
 * its number of days. Any other state returns the same challenge.
 */
export function withClipStartToday(c: Challenge, today: string): Challenge {
  if (!c.dailyClip || c.status !== 'active' || !isValidDayKey(today)) return c;
  if (today >= c.startDate) return c;
  return { ...c, startDate: today, endDate: addDays(today, clipPlanDays(c)) };
}

/** Missed days for the catch-up list: all of them, or the oldest and the newest ones. */
export function clipCatchupDays(gaps: string[], max = 14): string[] {
  if (max <= 0 || gaps.length <= max) return gaps;
  return [gaps[0], ...gaps.slice(-(max - 1))];
}

/** Start date of a new challenge. Only the 1 January option sets a fixed day. */
export function clipStartDate(
  dailyClip: boolean,
  startJan1: boolean,
  today = todayKey(),
): string | undefined {
  return dailyClip && startJan1 ? nextJanuaryFirst(today) : undefined;
}

/** Permission state of the camera or microphone for the capture sheet. */
export type ClipPermissionState = 'unknown' | 'undetermined' | 'granted' | 'denied';
/** Why the camera cannot be shown: refused, blocked by the page, or missing. */
export type ClipMountError = 'none' | 'denied' | 'blocked' | 'unavailable';
/**
 * What the capture sheet shows right now: checking permissions, asking for
 * them, denied, blocked by an embedding page, no camera, camera starting,
 * ready to record, or recording.
 */
export type ClipCaptureStatus =
  | 'checking'
  | 'ask'
  | 'denied'
  | 'blocked'
  | 'unavailable'
  | 'starting'
  | 'ready'
  | 'recording';

export interface ClipCaptureInput {
  native: boolean;
  cam: ClipPermissionState;
  mic: ClipPermissionState;
  /** Camera preview is live (native onCameraReady, web stream running). */
  ready: boolean;
  mount: ClipMountError;
  recording: boolean;
}

/** One state for camera and microphone; shared by the native view and the web recorder. */
export function clipCaptureStatus(i: ClipCaptureInput): ClipCaptureStatus {
  if (i.recording) return 'recording';
  if (i.native) {
    if (i.cam === 'unknown' || i.mic === 'unknown') return 'checking';
    if (i.cam === 'denied' || i.mic === 'denied') return 'denied';
    if (i.cam === 'undetermined' || i.mic === 'undetermined') return 'ask';
    if (i.mount === 'unavailable') return 'unavailable';
    return i.ready ? 'ready' : 'starting';
  }
  if (i.mount === 'blocked') return 'blocked';
  if (i.mount === 'denied') return 'denied';
  if (i.mount === 'unavailable') return 'unavailable';
  if (i.cam === 'denied') return 'denied';
  if (i.cam === 'unknown') return 'checking';
  if (i.cam === 'undetermined') return 'ask';
  return i.ready ? 'ready' : 'starting';
}

export type ClipCaptureMessageKey =
  | 'clipCameraDenied'
  | 'clipCameraDeniedWeb'
  | 'clipCameraBlocked'
  | 'clipCameraUnavailable';

/** Text for every state in which the camera cannot record. Ready, asking and recording return null. */
export function clipCaptureMessageKey(
  status: ClipCaptureStatus,
  native: boolean,
): ClipCaptureMessageKey | null {
  if (status === 'denied') return native ? 'clipCameraDenied' : 'clipCameraDeniedWeb';
  if (status === 'blocked') return 'clipCameraBlocked';
  if (status === 'unavailable') return 'clipCameraUnavailable';
  return null;
}

/** Usable pixel size of a video. Zero, nonsense or huge values become undefined. */
export interface ClipSize {
  width: number;
  height: number;
}

export function clipSize(width: unknown, height: unknown): ClipSize | undefined {
  if (typeof width !== 'number' || typeof height !== 'number') return undefined;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
  const w = Math.round(width);
  const h = Math.round(height);
  if (w <= 0 || h <= 0 || w > 10000 || h > 10000) return undefined;
  return { width: w, height: h };
}

/** Short side of a clip in pixels; portrait clips count by their width. */
export function clipShortSide(log: Pick<Log, 'clipWidth' | 'clipHeight'>): number | undefined {
  const size = clipSize(log.clipWidth, log.clipHeight);
  return size ? Math.min(size.width, size.height) : undefined;
}

export interface FilmUpscaleInfo {
  /** Clips in the film. */
  total: number;
  /** Clips with a known resolution. */
  known: number;
  /** Clips whose short side is below the tier: the file gets upscaled. */
  below: number;
  /** Lowest and highest short side among the known clips, in pixels. */
  lowest: number | null;
  highest: number | null;
}

/** Compares the clip resolutions of a film with one quality tier. */
export function filmUpscaleInfo(
  entries: Pick<FilmEntry, 'log'>[],
  tier: FilmTier,
): FilmUpscaleInfo {
  const tierShort = filmTierDef(tier).short;
  let known = 0;
  let below = 0;
  let lowest: number | null = null;
  let highest: number | null = null;
  for (const entry of entries) {
    const short = clipShortSide(entry.log);
    if (short === undefined) continue;
    known += 1;
    if (short < tierShort) below += 1;
    if (lowest === null || short < lowest) lowest = short;
    if (highest === null || short > highest) highest = short;
  }
  return { total: entries.length, known, below, lowest, highest };
}

export interface FilmEntry {
  log: Log;
  day: string;
  dayNumber: number;
  video: string;
}

/** Clips with a playable video, in date order. Missing days are skipped. */
export function clipFilmEntries(c: Challenge, side: Side): FilmEntry[] {
  const total = clipPlanDays(c);
  return clipLogsOf(c, side)
    .filter((log) => {
      if (!log.video) return false;
      const n = clipDayNumber(c, log.day);
      return n >= 1 && n <= total;
    })
    .map((log) => ({
      log,
      day: log.day,
      dayNumber: clipDayNumber(c, log.day),
      video: log.video as string,
    }));
}

/** Next clip after the current one, or null when the film is over. */
export function nextFilmIndex(index: number, clipCount: number): number | null {
  return index + 1 < clipCount ? index + 1 : null;
}

/** Missed days between two film clips; before the first clip from startDate. */
export function filmGapBefore(c: Challenge, previousDay: string | null, day: string): number {
  const gap = previousDay ? daysBetween(previousDay, day) - 1 : daysBetween(c.startDate, day);
  return Math.max(0, gap);
}

/** Share text of the film. No merged video is created; this is the summary. */
export function filmShareMessage(input: {
  title: string;
  filmed: number;
  total: number;
  lang: Lang;
}): string {
  if (input.lang === 'en') {
    return `My year as a film: ${input.title}. ${input.filmed} of ${input.total} days filmed.`;
  }
  return `Mein Jahr als Film: ${input.title}. ${input.filmed} von ${input.total} Tagen gefilmt.`;
}
