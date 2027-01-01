import { addDays, daysBetween, parseDay, todayKey } from './date';
import { countsAsTrackerLog } from './clips';
import { ME, participantIds, playerName, rivalsOf } from './players';
import {
  bestOf,
  doneCount,
  effectiveHigherWins,
  entryValue,
  validTaskIds,
} from './tracking';
import type { Challenge, Lang, Log, Side } from './types';

export interface RankingRow {
  id: Side;
  value: number;
  /** 1-based place. Ties share the same rank (1, 2, 2, 4). */
  rank: number;
}

export interface Standing {
  totals: Record<Side, number>;
  /** Current leader. null = tie. For savings this respects "first to target". */
  leader: Side | null;
  /** Difference between first and second place. 0 for a tie. */
  gap: number;
  /** First participant that reached the savings target, if any. */
  reachedFirst: Side | null;
  /** All participants, best first. */
  ranking: RankingRow[];
}

export function formatNumber(value: number, lang: Lang): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  const [intPart, fracPart] = String(Math.abs(rounded)).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'de' ? '.' : ',');
  const frac = fracPart ? (lang === 'de' ? `,${fracPart}` : `.${fracPart}`) : '';
  return (rounded < 0 ? '-' : '') + grouped + frac;
}

export function formatAmount(challenge: Challenge, value: number, lang: Lang): string {
  const n = formatNumber(value, lang);
  if (challenge.type === 'points') return `${n} ${lang === 'de' ? 'Pkt.' : 'pts'}`;
  return challenge.unit ? `${n} ${challenge.unit}` : n;
}

/** Splits the daily points evenly across all tasks, e.g. 4 tasks -> 25 each. */
export function taskPointValues(challenge: Challenge): number[] {
  const n = challenge.tasks.length;
  if (n === 0) return [];
  const base = Math.floor(challenge.dailyPoints / n);
  const rem = challenge.dailyPoints - base * n;
  return challenge.tasks.map((_, i) => base + (i < rem ? 1 : 0));
}

export function sumPoints(challenge: Challenge, taskIds: string[] | undefined): number {
  if (!taskIds || taskIds.length === 0) return 0;
  const values = taskPointValues(challenge);
  return challenge.tasks.reduce(
    (acc, task, i) => acc + (taskIds.includes(task.id) ? values[i] : 0),
    0,
  );
}

/**
 * True when a higher value wins. Penalties with the default sum tracking
 * always win with a lower value; checklists always favour more done tasks.
 */
export function higherWinsOf(challenge: Challenge): boolean {
  return effectiveHigherWins(challenge);
}

/**
 * Score per player: the sum of all entries, the single best entry, or the
 * number of ticked checklist tasks, depending on the challenge's tracking.
 */
export function totalsOf(challenge: Challenge): Record<Side, number> {
  const totals: Record<Side, number> = {};
  const ids = participantIds(challenge);
  for (const id of ids) totals[id] = 0;
  if (challenge.tracking === 'checklist') {
    for (const id of ids) totals[id] = doneCount(challenge, id);
    return totals;
  }
  if (challenge.tracking === 'best') {
    const higher = effectiveHigherWins(challenge);
    for (const id of ids) {
      totals[id] = bestOf(
        challenge.logs
          .filter((l) => l.side === id && countsAsTrackerLog(challenge, l))
          .map((l) => entryValue(challenge, l)),
        higher,
      );
    }
    return totals;
  }
  for (const log of challenge.logs) {
    if (!countsAsTrackerLog(challenge, log)) continue;
    totals[log.side] = (totals[log.side] ?? 0) + entryValue(challenge, log);
  }
  return totals;
}

export function computeStanding(challenge: Challenge): Standing {
  const totals = totalsOf(challenge);
  const ids = participantIds(challenge);
  const higherWins = higherWinsOf(challenge);

  const sorted = [...ids].sort((a, b) => {
    const va = totals[a] ?? 0;
    const vb = totals[b] ?? 0;
    const diff = higherWins ? vb - va : va - vb;
    if (diff !== 0) return diff;
    return ids.indexOf(a) - ids.indexOf(b);
  });

  let reachedFirst: Side | null = null;
  if (
    challenge.tracking === 'sum' &&
    challenge.type === 'savings' &&
    challenge.target &&
    challenge.target > 0
  ) {
    const target = challenge.target;
    let bestTime: number | null = null;
    for (const side of ids) {
      let running = 0;
      const sortedLogs = challenge.logs
        .filter((l) => l.side === side)
        .sort((a, b) => a.at.localeCompare(b.at));
      for (const l of sortedLogs) {
        running += entryValue(challenge, l);
        if (running >= target) {
          const at = new Date(l.at).getTime();
          if (bestTime == null || at < bestTime) {
            bestTime = at;
            reachedFirst = side;
          }
          break;
        }
      }
    }
  }

  const ranking: RankingRow[] = [];
  sorted.forEach((id, i) => {
    const value = totals[id] ?? 0;
    let rank = i + 1;
    if (i > 0 && value === (totals[sorted[i - 1]] ?? 0)) {
      rank = ranking[i - 1].rank;
    }
    ranking.push({ id, value, rank });
  });

  let leader: Side | null = null;
  if (sorted.length >= 1) {
    const top = sorted[0];
    const second = sorted[1];
    if (!second || (totals[top] ?? 0) !== (totals[second] ?? 0)) leader = top;
  }
  if (reachedFirst) leader = reachedFirst;

  const gap =
    sorted.length >= 2
      ? Math.abs((totals[sorted[0]] ?? 0) - (totals[sorted[1]] ?? 0))
      : 0;

  return { totals, leader, gap, reachedFirst, ranking };
}

export function logsForDay(challenge: Challenge, day: string): Record<Side, Log | undefined> {
  const found: Record<Side, Log | undefined> = {};
  for (const l of challenge.logs) {
    // Daily clips are extra proof and never replace a points check-in.
    if (l.day === day && !l.clip) found[l.side] = l;
  }
  return found;
}

export type CountdownState =
  | { kind: 'finished'; days: 0 }
  | { kind: 'expired'; days: 0 }
  | { kind: 'lastDay'; days: 0 }
  | { kind: 'upcoming'; days: number }
  | { kind: 'days'; days: number };

export function countdownOf(challenge: Challenge, today = todayKey()): CountdownState {
  if (challenge.status === 'finished') return { kind: 'finished', days: 0 };
  if (today < challenge.startDate) {
    return { kind: 'upcoming', days: Math.max(1, daysBetween(today, challenge.startDate)) };
  }
  if (today > challenge.endDate) return { kind: 'expired', days: 0 };
  const left = daysBetween(today, challenge.endDate);
  if (left <= 0) return { kind: 'lastDay', days: 0 };
  return { kind: 'days', days: left };
}

/** Share of the tug-of-war bar for "me" (1v1 only). Lower-wins modes flip the bar. */
export function meBarShare(challenge: Challenge, standing: Standing): number {
  if (challenge.tracking === 'sum' && challenge.type === 'savings' && standing.reachedFirst) {
    return standing.reachedFirst === ME ? 1 : 0;
  }
  const me = standing.totals[ME] ?? 0;
  const rival = standing.totals.rival ?? 0;
  const total = me + rival;
  if (total <= 0) return 0.5;
  const lowerWins =
    challenge.tracking === 'sum'
      ? challenge.type === 'penalty'
      : challenge.tracking === 'best' && !effectiveHigherWins(challenge);
  return lowerWins ? rival / total : me / total;
}

export function weeksLeft(endDate: string, today = todayKey()): number {
  return Math.max(0, daysBetween(today, endDate)) / 7;
}

export function datePlus(key: string, days: number): string {
  return addDays(key, days);
}

/** Monday of the week that contains the given day. */
export function startOfWeek(day: string): string {
  const d = parseDay(day);
  const offset = (d.getDay() + 6) % 7;
  return addDays(day, -offset);
}

/** Consecutive days with an entry, counted back from today or yesterday. */
export function streakOf(challenge: Challenge, side: Side, today = todayKey()): number {
  const days = new Set(
    challenge.logs
      .filter((l) => l.side === side && countsAsTrackerLog(challenge, l))
      .map((l) => l.day),
  );
  let cursor = days.has(today) ? today : addDays(today, -1);
  if (!days.has(cursor)) return 0;
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Longest run of consecutive days with an entry. */
export function bestStreakOf(challenge: Challenge, side: Side): number {
  const days = [
    ...new Set(
      challenge.logs
        .filter((l) => l.side === side && countsAsTrackerLog(challenge, l))
        .map((l) => l.day),
    ),
  ].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of days) {
    run = prev != null && daysBetween(prev, day) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return best;
}

export interface WeeklyRecap {
  /** Monday and Sunday of the current week. */
  start: string;
  end: string;
  meCount: number;
  /** Days of this week (YYYY-MM-DD) on which "me" has at least one entry. */
  meDays: string[];
  /** One row per other player name, busiest first. */
  rivals: { name: string; count: number }[];
}

export function weeklyRecap(challenges: Challenge[], today = todayKey()): WeeklyRecap {
  const start = startOfWeek(today);
  const end = addDays(start, 6);
  const inWeek = (day: string) => day >= start && day <= end;
  let meCount = 0;
  const meDays = new Set<string>();
  const rivalCounts = new Map<string, number>();
  for (const c of challenges) {
    for (const r of rivalsOf(c)) {
      if (!rivalCounts.has(r.name)) rivalCounts.set(r.name, 0);
    }
  }
  for (const c of challenges) {
    for (const l of c.logs) {
      if (!inWeek(l.day)) continue;
      if (!countsAsTrackerLog(c, l)) continue;
      if (l.side === ME) {
        meCount += 1;
        meDays.add(l.day);
      } else {
        const name = playerName(c, l.side, '');
        rivalCounts.set(name, (rivalCounts.get(name) ?? 0) + 1);
      }
    }
  }
  const rivals = [...rivalCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { start, end, meCount, meDays: [...meDays].sort(), rivals };
}

/** Biggest lead "me" ever had over the best other player, in the challenge's unit. */
export function longestLeadOf(challenge: Challenge): number {
  const ids = participantIds(challenge);
  const others = ids.filter((id) => id !== ME);
  if (others.length === 0) return 0;
  const sorted = [...challenge.logs].sort((a, b) => a.at.localeCompare(b.at));
  const higherWins = higherWinsOf(challenge);
  const kind = challenge.tracking;
  const totals: Record<Side, number> = {};
  for (const id of ids) totals[id] = 0;
  let best = 0;
  for (const log of sorted) {
    if (kind === 'checklist') {
      totals[log.side] = (totals[log.side] ?? 0) + validTaskIds(challenge, log.taskIds).length;
    } else if (kind === 'best') {
      const v = entryValue(challenge, log);
      const cur = totals[log.side] ?? 0;
      if (v > 0) {
        totals[log.side] =
          cur === 0 ? v : higherWins ? Math.max(cur, v) : Math.min(cur, v);
      }
    } else {
      totals[log.side] = (totals[log.side] ?? 0) + entryValue(challenge, log);
    }
    const meTotal = totals[ME] ?? 0;
    const otherValues = others.map((id) => totals[id] ?? 0);
    const bestOther = higherWins ? Math.max(...otherValues) : Math.min(...otherValues);
    const lead = higherWins ? meTotal - bestOther : bestOther - meTotal;
    if (lead > best) best = lead;
  }
  return best;
}

export interface ProfileStats {
  active: number;
  finished: number;
  entries: number;
  bestStreak: number;
  longestLead: { gap: number; challenge: Challenge } | null;
}

export function profileStats(challenges: Challenge[], today = todayKey()): ProfileStats {
  let bestStreak = 0;
  let longestLead: ProfileStats['longestLead'] = null;
  let entries = 0;
  for (const c of challenges) {
    entries += c.logs.filter((l) => countsAsTrackerLog(c, l)).length;
    bestStreak = Math.max(bestStreak, bestStreakOf(c, ME));
    const gap = longestLeadOf(c);
    if (gap > 0 && (!longestLead || gap > longestLead.gap)) {
      longestLead = { gap, challenge: c };
    }
  }
  return {
    active: challenges.filter((c) => c.status === 'active').length,
    finished: challenges.filter((c) => c.status === 'finished').length,
    entries,
    bestStreak,
    longestLead,
  };
}
