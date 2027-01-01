import { addDays, daysBetween, todayKey } from './date';
import { countsAsTrackerLog } from './clips';
import { trackerRefDay } from './trackerHistory';
import { usesChecklist, usesDailyTasks, usesPenaltySheet, validTaskIds } from './tracking';
import type { Challenge, Side } from './types';

/**
 * Series per challenge: how many days in a row the daily goal was reached.
 * A missed day breaks the series. The first successful day after a gap is a
 * comeback attempt and is kept for the challenge and the weekly review.
 */
export type SeriesMode = 'points' | 'penalty' | 'checklist' | 'entry';

export interface SeriesComeback {
  /** First successful day after the gap. */
  day: string;
  /** Number of missed days directly before it. */
  gap: number;
  /** Last successful day before the gap, if any. */
  previous: string | null;
}

export interface ChallengeSeries {
  mode: SeriesMode;
  from: string;
  to: string;
  /** Days on which the daily goal was reached, sorted. */
  days: string[];
  daySet: Set<string>;
  /** Length of the series that is still alive. Today may still be logged. */
  current: number;
  /** Longest series inside the challenge. */
  best: number;
  /** Last day of the current series, or null when it is broken. */
  currentRunEnd: string | null;
  comebacks: SeriesComeback[];
  comebackDays: Set<string>;
  /** Series length ending at each successful day. */
  runByDay: Map<string, number>;
}

/** What counts as a successful day for this tracker. */
export function seriesModeOf(c: Challenge): SeriesMode {
  if (usesDailyTasks(c)) return 'points';
  if (usesPenaltySheet(c)) return 'penalty';
  if (usesChecklist(c)) return 'checklist';
  return 'entry';
}

/**
 * Days of the challenge on which `side` reached the daily goal:
 * - points duels: all daily tasks done (or any entry when there are no tasks)
 * - penalty duels: every day without a logged penalty
 * - checklists: day of a checklist entry with a task or proof
 * - all value trackers: every day with at least one own entry
 */
export function achievedDaysOf(
  challenge: Challenge,
  side: Side,
  today = todayKey(),
  ref = trackerRefDay(challenge, today),
): string[] {
  const from = challenge.startDate;
  const to = ref;
  if (from > to) return [];
  if (from > today) return [];
  const inRange = (day: string) => day >= from && day <= to;
  // Daily clips count for the series only in the daily clip template.
  const mine = challenge.logs.filter(
    (l) => l.side === side && inRange(l.day) && countsAsTrackerLog(challenge, l),
  );
  const mode = seriesModeOf(challenge);

  if (mode === 'penalty') {
    const missed = new Set(mine.map((l) => l.day));
    const out: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!missed.has(d)) out.push(d);
    }
    return out;
  }

  if (mode === 'points') {
    const hasTasks = challenge.tasks.length > 0;
    const byDay = new Map<string, number>();
    for (const l of mine) {
      byDay.set(l.day, (byDay.get(l.day) ?? 0) + (l.points ?? l.amount ?? 0));
    }
    const out: string[] = [];
    for (const [day, pts] of byDay) {
      if (!hasTasks || pts >= challenge.dailyPoints) out.push(day);
    }
    return out.sort();
  }

  if (mode === 'checklist') {
    const days = new Set<string>();
    for (const l of mine) {
      if (validTaskIds(challenge, l.taskIds).length > 0 || l.photo || l.video) days.add(l.day);
    }
    return [...days].sort();
  }

  return [...new Set(mine.map((l) => l.day))].sort();
}

export function buildChallengeSeries(
  challenge: Challenge,
  side: Side,
  today = todayKey(),
): ChallengeSeries {
  const from = challenge.startDate;
  const to = trackerRefDay(challenge, today);
  const days = achievedDaysOf(challenge, side, today, to);
  const daySet = new Set(days);
  const runByDay = new Map<string, number>();
  const comebacks: SeriesComeback[] = [];
  let best = 0;
  let run = 0;
  let prev: string | null = null;

  for (const day of days) {
    const consecutive = prev !== null && daysBetween(prev, day) === 1;
    run = consecutive ? run + 1 : 1;
    runByDay.set(day, run);
    if (run > best) best = run;
    if (!consecutive) {
      // A gap at the very start counts from the challenge's first day.
      const before = prev ?? addDays(from, -1);
      const gap = daysBetween(before, day) - 1;
      if (gap > 0) comebacks.push({ day, gap, previous: prev });
    }
    prev = day;
  }

  // While the day is still running, yesterday's series stays alive.
  const grace = challenge.status === 'active' && to === today;
  let currentRunEnd: string | null = null;
  if (runByDay.has(to)) currentRunEnd = to;
  else if (grace && runByDay.has(addDays(to, -1))) currentRunEnd = addDays(to, -1);
  const current = currentRunEnd ? runByDay.get(currentRunEnd) ?? 0 : 0;

  return {
    mode: seriesModeOf(challenge),
    from,
    to,
    days,
    daySet,
    current,
    best,
    currentRunEnd,
    comebacks,
    comebackDays: new Set(comebacks.map((c) => c.day)),
    runByDay,
  };
}

export type SeriesStripState = 'done' | 'comeback' | 'missed' | 'open' | 'idle';

/** The last `count` days up to the series reference day, oldest first. */
export function seriesStripDays(
  series: ChallengeSeries,
  today = todayKey(),
  count = 14,
): { day: string; state: SeriesStripState }[] {
  const out: { day: string; state: SeriesStripState }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const day = addDays(series.to, -i);
    let state: SeriesStripState;
    if (day < series.from || day > series.to || day > today) state = 'idle';
    else if (series.comebackDays.has(day)) state = 'comeback';
    else if (series.daySet.has(day)) state = 'done';
    else if (day === today) state = 'open';
    else state = 'missed';
    out.push({ day, state });
  }
  return out;
}

/** Longest run of consecutive days inside a set of day keys. */
export function longestRunOfDays(days: Iterable<string>): number {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...new Set(days)].sort()) {
    run = prev !== null && daysBetween(prev, day) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return best;
}
