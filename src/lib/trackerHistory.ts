import { addDays, dayKey, daysBetween, todayKey } from './date';
import { countsAsTrackerLog } from './clips';
import { higherWinsOf } from './scoring';
import { bestOf, doneTaskIds, entryValue, validTaskIds } from './tracking';
import type { Challenge, Log, Side } from './types';

/**
 * Per-tracker history for the detail page: own value per day (sum, points or
 * best entry) as a line, plus best value, 7/30 day averages and entry count.
 * Checklists have no day series; they show the completion rate instead.
 */
export type TrackerRange = '7' | '30' | 'all';

export interface TrackerPoint {
  key: string;
  start: string;
  end: string;
  /** Own value in this bucket (sum or best entry). */
  value: number;
  /** Own entries in this bucket. */
  count: number;
}

export interface ChecklistRate {
  done: number;
  total: number;
  pct: number;
}

export interface TrackerHistoryData {
  range: TrackerRange;
  unit: 'day' | 'week';
  from: string;
  to: string;
  points: TrackerPoint[];
  entriesInRange: number;
  entriesTotal: number;
  best: number | null;
  avg7: number | null;
  avg30: number | null;
  maxValue: number;
  checklist: ChecklistRate | null;
}

/** Up to this many days \"all\" stays daily; longer challenges use weeks. */
export const TRACKER_WEEK_MAX_DAYS = 92;

export function clampDay(day: string, min: string, max: string): string {
  if (day < min) return min;
  if (day > max) return max;
  return day;
}

/**
 * Last day that belongs to the challenge: today for a running challenge,
 * the finish day for a finished one, always inside start and end.
 */
export function trackerRefDay(challenge: Challenge, today = todayKey()): string {
  const raw =
    challenge.status === 'finished'
      ? challenge.finishedAt
        ? dayKey(new Date(challenge.finishedAt))
        : challenge.endDate
      : today;
  return clampDay(raw, challenge.startDate, challenge.endDate);
}

export function buildTrackerHistory(
  challenge: Challenge,
  side: Side,
  range: TrackerRange,
  today = todayKey(),
): TrackerHistoryData {
  const start = challenge.startDate;
  const ref = trackerRefDay(challenge, today);
  const checklist = challenge.tracking === 'checklist';
  const mine = challenge.logs.filter(
    (l) =>
      l.side === side &&
      l.day >= start &&
      l.day <= challenge.endDate &&
      countsAsTrackerLog(challenge, l),
  );

  if (checklist) {
    const done = doneTaskIds(challenge, side).length;
    const total = challenge.tasks.length;
    return {
      range,
      unit: 'day',
      from: start,
      to: ref,
      points: [],
      entriesInRange: mine.length,
      entriesTotal: mine.length,
      best: null,
      avg7: null,
      avg30: null,
      maxValue: 0,
      checklist: { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 },
    };
  }

  const higher = higherWinsOf(challenge);
  const bestKind = challenge.tracking === 'best';
  const byDay = new Map<string, Log[]>();
  for (const log of mine) {
    const list = byDay.get(log.day);
    if (list) list.push(log);
    else byDay.set(log.day, [log]);
  }
  const dailyValue = new Map<string, number>();
  for (const [day, logs] of byDay) {
    dailyValue.set(
      day,
      bestKind
        ? bestOf(logs.map((l) => entryValue(challenge, l)), higher)
        : logs.reduce((n, l) => n + entryValue(challenge, l), 0),
    );
  }
  const dayValue = (day: string) => dailyValue.get(day) ?? 0;

  const bestRaw = bestOf(mine.map((l) => entryValue(challenge, l)), higher);
  const entriesTotal = mine.length;
  const best = entriesTotal > 0 && bestRaw > 0 ? bestRaw : null;

  const avgOver = (n: number): number => {
    const wStart = clampDay(addDays(ref, -(n - 1)), start, ref);
    const days = daysBetween(wStart, ref) + 1;
    if (days <= 0) return 0;
    let sum = 0;
    for (let d = wStart; d <= ref; d = addDays(d, 1)) sum += dayValue(d);
    return sum / days;
  };

  const windowDays = range === '7' ? 7 : range === '30' ? 30 : null;
  const from = windowDays ? clampDay(addDays(ref, -(windowDays - 1)), start, ref) : start;
  const spanDays = daysBetween(from, ref) + 1;
  const unit: 'day' | 'week' =
    range === 'all' && spanDays > TRACKER_WEEK_MAX_DAYS ? 'week' : 'day';

  const points: TrackerPoint[] = [];
  if (unit === 'day') {
    for (let d = from; d <= ref; d = addDays(d, 1)) {
      const logs = byDay.get(d) ?? [];
      points.push({
        key: d,
        start: d,
        end: d,
        value: dayValue(d),
        count: logs.length,
      });
    }
  } else {
    let cursor = from;
    let guard = 0;
    while (cursor <= ref && guard < 400) {
      guard += 1;
      let end = addDays(cursor, 6);
      if (end > ref) end = ref;
      const values: number[] = [];
      let count = 0;
      for (let d = cursor; d <= end; d = addDays(d, 1)) {
        const v = dayValue(d);
        if (v > 0) values.push(v);
        count += byDay.get(d)?.length ?? 0;
      }
      const value = bestKind
        ? bestOf(values, higher)
        : values.reduce((n, v) => n + v, 0);
      points.push({ key: cursor, start: cursor, end, value, count });
      cursor = addDays(end, 1);
    }
  }

  return {
    range,
    unit,
    from,
    to: ref,
    points,
    entriesInRange: mine.filter((l) => l.day >= from && l.day <= ref).length,
    entriesTotal,
    best,
    avg7: avgOver(7),
    avg30: avgOver(30),
    maxValue: Math.max(0, ...points.map((p) => p.value)),
    checklist: null,
  };
}

/**
 * Own days with at least one entry inside the challenge range. Checklist
 * logs count only when a task or proof stays in them.
 */
export function ownEntryDays(challenge: Challenge, side: Side): string[] {
  const days = new Set<string>();
  for (const log of challenge.logs) {
    if (log.side !== side) continue;
    if (log.day < challenge.startDate || log.day > challenge.endDate) continue;
    if (!countsAsTrackerLog(challenge, log)) continue;
    if (
      challenge.tracking === 'checklist' &&
      validTaskIds(challenge, log.taskIds).length === 0 &&
      !log.photo &&
      !log.video
    ) {
      continue;
    }
    days.add(log.day);
  }
  return [...days].sort();
}
