import { clipFilmedCount, clipLogsOf, clipPlanDays, countsAsTrackerLog } from './clips';
import { daysBetween, formatDay, todayKey } from './date';
import type { Translate } from './i18n';
import { ME } from './players';
import { computeStanding, formatNumber, higherWinsOf } from './scoring';
import { achievedDaysOf, longestRunOfDays } from './series';
import { doneCount, entryValue, validTaskIds } from './tracking';
import type { Challenge, Lang, WrappedLook } from './types';

/** Longest own run of achieved days. 0 when nothing was achieved. */
export type WrappedMilestone = 'target' | 'best' | 'streak' | 'start' | 'none';

export interface WrappedStats {
  /** Days on which the local player reached the daily goal. */
  achievedDays: number;
  /** Length of the challenge in days. */
  totalDays: number;
  /** Longest run of achieved days. */
  bestStreak: number;
  /** Headline total in the challenge unit ("Zahl des Jahres"). */
  number: number;
  /** Best single day: sum, best entry, or most tasks in a day. */
  bestDay: number;
  targetReached: boolean;
  target: number | null;
  /** Ticked checklist tasks and task count, only for checklists. */
  tasksDone: number | null;
  tasksTotal: number | null;
  /** Filmed clips and clip plan days, only for daily clip challenges. */
  clips: number | null;
  clipTotal: number | null;
  /** First day with an own entry or clip, null when nothing happened yet. */
  firstDay: string | null;
  firstIsClip: boolean;
  /** Own tracker entries (clips only when they count as entries). */
  entries: number;
  milestone: WrappedMilestone;
  milestoneValue: number;
  /** Calendar year of the start day. */
  year: number;
}

/** Finished and running challenges have a review. Not yet started ones do not. */
export function wrappedAvailable(c: Challenge, today = todayKey()): boolean {
  return c.status === 'finished' || c.startDate <= today;
}

/**
 * Review numbers for one challenge of the local player. Works for every
 * tracker: value days, best entries, daily tasks, checklists, penalties and
 * daily clips.
 */
export function wrappedStats(c: Challenge, today = todayKey()): WrappedStats {
  const achieved = achievedDaysOf(c, ME, today);
  const achievedDays = achieved.length;
  const bestStreak = longestRunOfDays(achieved);
  const number = computeStanding(c).totals[ME] ?? 0;
  const checklist = c.tracking === 'checklist';
  const penalty = c.tracking === 'sum' && c.type === 'penalty';
  const higher = higherWinsOf(c);

  const mine = c.logs.filter((l) => l.side === ME && countsAsTrackerLog(c, l));
  const entries = mine.length;

  // Best single day: sum of the day's entries, best entry, or most tasks.
  // A lower-is-better best tracker takes the lowest daily entry as its best day.
  const byDay = new Map<string, number>();
  for (const log of mine) {
    const value = checklist ? validTaskIds(c, log.taskIds).length : entryValue(c, log);
    const cur = byDay.get(log.day) ?? 0;
    if (c.tracking === 'best') {
      if (value > 0) byDay.set(log.day, cur === 0 ? value : higher ? Math.max(cur, value) : Math.min(cur, value));
    } else {
      byDay.set(log.day, cur + value);
    }
  }
  const lowerBest = c.tracking === 'best' && !higher;
  let bestDay = 0;
  for (const value of byDay.values()) {
    if (value <= 0) continue;
    if (bestDay === 0) bestDay = value;
    else bestDay = lowerBest ? Math.min(bestDay, value) : Math.max(bestDay, value);
  }

  const tasksDone = checklist ? doneCount(c, ME) : null;
  const tasksTotal = checklist ? c.tasks.length : null;

  const clips = c.dailyClip === true ? clipFilmedCount(c, ME) : null;
  const clipTotal = c.dailyClip === true ? clipPlanDays(c) : null;
  const firstClipDay =
    c.dailyClip === true && (clips ?? 0) > 0 ? clipLogsOf(c, ME)[0]?.day ?? null : null;

  const firstLog =
    mine.length > 0 ? [...mine].sort((a, b) => a.day.localeCompare(b.day))[0] : undefined;
  let firstDay: string | null = firstLog?.day ?? null;
  let firstIsClip = firstLog?.clip === true;
  if (!firstDay && firstClipDay) {
    firstDay = firstClipDay;
    firstIsClip = true;
  }

  const target = c.target && c.target > 0 ? c.target : null;
  const targetReached =
    target !== null && number > 0 && (higher ? number >= target : number <= target);
  // A checklist with every task ticked counts as its own target.
  const checklistDone = checklist && tasksTotal !== null && tasksTotal > 0 && tasksDone === tasksTotal;

  let milestone: WrappedMilestone = 'none';
  let milestoneValue = 0;
  if (targetReached) {
    milestone = 'target';
    milestoneValue = number;
  } else if (checklistDone) {
    milestone = 'target';
    milestoneValue = tasksDone ?? 0;
  } else if (!penalty && bestDay > 1) {
    milestone = 'best';
    milestoneValue = bestDay;
  } else if (bestStreak >= 2) {
    milestone = 'streak';
    milestoneValue = bestStreak;
  } else if (firstDay) {
    milestone = 'start';
  }

  return {
    achievedDays,
    totalDays: Math.max(1, daysBetween(c.startDate, c.endDate)),
    bestStreak,
    number,
    bestDay,
    targetReached,
    target,
    tasksDone,
    tasksTotal,
    clips,
    clipTotal,
    firstDay,
    firstIsClip,
    entries,
    milestone,
    milestoneValue,
    year: Number(c.startDate.slice(0, 4)),
  };
}

export interface WrappedPalette {
  id: string;
  /** Dark background of the premium cards. The cards bring their own colors in both themes. */
  bg: string;
  surface: string;
  accent: string;
  text: string;
  muted: string;
}

/** Fixed palettes for the premium Wrapped. All keep text and accent readable on the dark card. */
export const WRAPPED_PALETTES: WrappedPalette[] = [
  { id: 'lime', bg: '#0B1203', surface: '#1A260C', accent: '#C6F432', text: '#F7F9F2', muted: '#B4C0A2' },
  { id: 'coral', bg: '#1C0D0B', surface: '#301813', accent: '#FF7A6B', text: '#FFF6F4', muted: '#D3B4AE' },
  { id: 'ocean', bg: '#07131F', surface: '#12273A', accent: '#6EB6FF', text: '#F2F8FF', muted: '#A9BDD1' },
  { id: 'gold', bg: '#191205', surface: '#2E2109', accent: '#FFC447', text: '#FFF9EC', muted: '#D0BE92' },
  { id: 'violet', bg: '#120C1F', surface: '#221939', accent: '#B7A4FF', text: '#F7F3FF', muted: '#BBAFD6' },
];

/** Value in the challenge unit, e.g. "100 km", "100 Pkt." or "3 Aufgaben". */
export function wrappedAmount(
  challenge: Challenge,
  value: number,
  t: Translate,
  lang: Lang,
): string {
  const n = formatNumber(value, lang);
  if (challenge.tracking === 'checklist') return `${n} ${t('tasksWord')}`;
  if (challenge.type === 'points') return `${n} ${t('unitPoints')}`;
  const unit = (challenge.unit ?? '').trim();
  if (!unit) return n;
  // Day units read "1 Tag" / "1 day" in the singular.
  if (value === 1 && /^(tag|tage|day|days)$/i.test(unit)) return lang === 'de' ? '1 Tag' : '1 day';
  return `${n} ${unit}`;
}

/** One-line text of the biggest milestone, or the calm "still open" line. */
export function wrappedMilestoneText(
  challenge: Challenge,
  stats: WrappedStats,
  t: Translate,
  lang: Lang,
): string {
  switch (stats.milestone) {
    case 'target':
      return challenge.tracking === 'checklist'
        ? t('wrappedMilestoneChecklist')
        : t('wrappedMilestoneTarget', {
            value: wrappedAmount(challenge, stats.milestoneValue, t, lang),
          });
    case 'best':
      return t('wrappedMilestoneBest', {
        value: wrappedAmount(challenge, stats.milestoneValue, t, lang),
      });
    case 'streak':
      return t('wrappedMilestoneStreak', { n: stats.milestoneValue });
    case 'start':
      return stats.firstDay
        ? t(stats.firstIsClip ? 'wrappedMilestoneStartClip' : 'wrappedMilestoneStart', {
            date: formatDay(stats.firstDay, lang),
          })
        : t('wrappedMilestoneNone');
    default:
      return t('wrappedMilestoneNone');
  }
}

export type WrappedCardKind = 'cover' | 'days' | 'streak' | 'milestone' | 'number' | 'clips' | 'closing';

/** Cards of the premium deck in reading order. Film challenges get the clip card. */
export function wrappedCardKinds(stats: WrappedStats): WrappedCardKind[] {
  const kinds: WrappedCardKind[] = ['cover', 'days', 'streak', 'milestone', 'number'];
  if (stats.clips !== null) kinds.push('clips');
  kinds.push('closing');
  return kinds;
}

export const DEFAULT_WRAPPED_COLOR = WRAPPED_PALETTES[0].id;
export const WRAPPED_MAX_PHOTOS = 3;

export function wrappedPaletteOf(id: string | undefined): WrappedPalette {
  return WRAPPED_PALETTES.find((p) => p.id === id) ?? WRAPPED_PALETTES[0];
}

/** Keeps only valid photos (at most three) and known palette ids. */
export function normalizeWrappedLooks(raw: unknown): Record<string, WrappedLook> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const out: Record<string, WrappedLook> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || typeof value !== 'object' || value === null || Array.isArray(value)) continue;
    const obj = value as Record<string, unknown>;
    const look: WrappedLook = {};
    if (Array.isArray(obj.photos)) {
      const photos = obj.photos
        .filter((p): p is string => typeof p === 'string' && p.length > 0)
        .slice(0, WRAPPED_MAX_PHOTOS);
      if (photos.length > 0) look.photos = photos;
    }
    if (typeof obj.color === 'string' && WRAPPED_PALETTES.some((p) => p.id === obj.color)) {
      look.color = obj.color;
    }
    if (Object.keys(look).length > 0) out[id] = look;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
