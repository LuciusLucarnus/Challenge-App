import { addDays, dayKey, daysBetween, todayKey } from './date';
import type { TKey } from './i18n';
import { participantIds } from './players';
import type { Challenge, EscalationConfig, EscalationKind, Side } from './types';

/** Ways the daily goal can grow. */
export const ESCALATION_KINDS: EscalationKind[] = ['fixed', 'step', 'double'];

/** Upper guard for uncapped doubling: keeps goals finite and readable. */
export const MAX_ESCALATION_GOAL = 1_000_000_000;

type EscTranslate = (key: TKey, vars?: Record<string, string | number>) => string;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** True when the challenge runs on a growing daily goal. */
export function escalationEnabled(c: Challenge): boolean {
  return !!c.escalation;
}

/** Valid escalation settings from stored or imported data, or undefined. */
export function normalizeEscalation(raw: unknown): EscalationConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  // Round first: 0.001 would pass a plain > 0 check and become a zero goal.
  if (typeof r.start !== 'number' || !Number.isFinite(r.start)) return undefined;
  const start = round2(r.start);
  if (!(start > 0)) return undefined;
  if (r.kind !== 'fixed' && r.kind !== 'step' && r.kind !== 'double') return undefined;
  const config: EscalationConfig = { start, kind: r.kind };
  if (r.kind === 'step') {
    if (typeof r.step !== 'number' || !Number.isFinite(r.step)) return undefined;
    const step = round2(r.step);
    if (!(step > 0)) return undefined;
    config.step = step;
  }
  // A cap below the start amount would make day 1 miss its own goal: drop it.
  if (typeof r.cap === 'number' && Number.isFinite(r.cap)) {
    const cap = round2(r.cap);
    if (cap >= start) config.cap = cap;
  }
  return config;
}

/** Goal of one 1-based day. Days below 1 count as day 1. Capped and rounded. */
export function escalationGoal(config: EscalationConfig, day: number): number {
  const n = Math.max(1, Math.floor(day));
  let value: number;
  if (config.kind === 'double') value = config.start * Math.pow(2, n - 1);
  else if (config.kind === 'step') value = config.start + (config.step ?? 0) * (n - 1);
  else value = config.start;
  if (config.cap !== undefined && config.cap > 0) value = Math.min(value, config.cap);
  if (!Number.isFinite(value) || value > MAX_ESCALATION_GOAL) value = MAX_ESCALATION_GOAL;
  return round2(value);
}

/** Goals of days 1 to `days`, e.g. for the preview before the start. */
export function escalationPlan(config: EscalationConfig, days: number): number[] {
  const count = Math.max(0, Math.floor(days));
  return Array.from({ length: count }, (_, i) => escalationGoal(config, i + 1));
}

/** One-line rule summary like "Tag 1: 10 Wdh., jeden Tag +10, max. 500 Wdh.". */
export function escalationRuleText(
  config: EscalationConfig,
  unit: string,
  t: EscTranslate,
  fmt: (n: number) => string,
): string {
  const u = unit.trim();
  const withUnit = (n: number) => (u ? `${fmt(n)} ${u}` : fmt(n));
  const start = withUnit(config.start);
  const base =
    config.kind === 'fixed'
      ? t('escRuleFixed', { start })
      : config.kind === 'step'
        ? t('escRuleStep', { start, step: fmt(config.step ?? 0) })
        : t('escRuleDouble', { start });
  return config.cap !== undefined ? `${base}, ${t('escRuleCap', { cap: withUnit(config.cap) })}` : base;
}

/** Number of days in the plan: day 1 is startDate, the last day is endDate - 1. */
export function escalationDays(c: Challenge): number {
  return Math.max(1, daysBetween(c.startDate, c.endDate));
}

/** 1-based day number of a calendar day. Values below 1 lie before the start. */
export function escalationDayNumber(c: Challenge, day: string): number {
  return daysBetween(c.startDate, day) + 1;
}

/** Last calendar day of the plan. */
export function escalationLastDay(c: Challenge): string {
  return addDays(c.startDate, escalationDays(c) - 1);
}

/** Day that decides which completed days exist: the finish day for finished challenges. */
export function escalationEvalDay(c: Challenge, today = todayKey()): string {
  if (c.status === 'finished' && c.finishedAt) return dayKey(new Date(c.finishedAt));
  return today;
}

/** Goal of a calendar day inside the plan, or null outside the plan. */
export function escalationGoalOn(c: Challenge, day: string): number | null {
  if (!c.escalation) return null;
  const n = escalationDayNumber(c, day);
  if (n < 1 || n > escalationDays(c)) return null;
  return escalationGoal(c.escalation, n);
}

/** Sum of all logged amounts of one player on one calendar day. */
export function escalationAmountOn(c: Challenge, side: Side, day: string): number {
  let sum = 0;
  for (const log of c.logs) {
    if (log.side !== side || log.day !== day || log.clip) continue;
    sum += log.amount ?? 0;
  }
  return round2(sum);
}

/** A day is done when the summed amount reaches the goal of that day. */
export function escalationDayDone(c: Challenge, side: Side, day: string): boolean {
  const goal = escalationGoalOn(c, day);
  if (goal === null) return false;
  return escalationAmountOn(c, side, day) + 1e-9 >= goal;
}

export interface EscalationToday {
  /** The challenge has not started yet. */
  before: boolean;
  /** The plan is over: today lies after the last day. */
  after: boolean;
  /** 1-based day number, clamped to the plan. */
  day: number;
  days: number;
  goal: number;
  amount: number;
  done: boolean;
}

/** Today's goal, logged amount and progress of one player. */
export function escalationToday(c: Challenge, side: Side, today = todayKey()): EscalationToday {
  const days = escalationDays(c);
  const config = c.escalation ?? { start: 1, kind: 'fixed' as EscalationKind };
  if (today < c.startDate) {
    return {
      before: true,
      after: false,
      day: 1,
      days,
      goal: escalationGoal(config, 1),
      amount: 0,
      done: false,
    };
  }
  if (today > escalationLastDay(c)) {
    return {
      before: false,
      after: true,
      day: days,
      days,
      goal: escalationGoal(config, days),
      amount: 0,
      done: false,
    };
  }
  const day = escalationDayNumber(c, today);
  const goal = escalationGoal(config, day);
  const amount = escalationAmountOn(c, side, today);
  return { before: false, after: false, day, days, goal, amount, done: amount + 1e-9 >= goal };
}

/** Completed days of the plan before the evaluation day without reaching the goal. */
export function escalationMissedDays(
  c: Challenge,
  side: Side,
  today = todayKey(),
): string[] {
  if (!c.escalation) return [];
  const evalDay = escalationEvalDay(c, today);
  if (evalDay <= c.startDate) return [];
  const last = escalationLastDay(c);
  const yesterday = addDays(evalDay, -1);
  const end = yesterday < last ? yesterday : last;
  const missed: string[] = [];
  let guard = 0;
  for (let day = c.startDate; day <= end && guard < 4000; day = addDays(day, 1)) {
    guard += 1;
    if (!escalationDayDone(c, side, day)) missed.push(day);
  }
  return missed;
}

/** True while a player has not missed a completed day. */
export function escalationIn(c: Challenge, side: Side, today = todayKey()): boolean {
  return escalationMissedDays(c, side, today).length === 0;
}

export interface EscalationMiss {
  side: Side;
  day: string;
  /** 1-based day number of the first missed day. */
  dayNumber: number;
}

export interface EscalationOutcome {
  enabled: boolean;
  solo: boolean;
  /** Participants with at least one missed day, in the order they first missed. */
  out: Side[];
  /** First missed day of every participant that is out. */
  misses: EscalationMiss[];
  /** Participant(s) with the earliest missed day. More than one on a tie. */
  firstOut: Side[];
  firstOutDay: string | null;
  firstOutDayNumber: number | null;
  /** Participants without a missed day. */
  alive: Side[];
  /** At least one out and at most one left in. */
  decided: boolean;
  /** Last participant in, or the one who lasted longest when everyone is out; null for solo and ties. */
  winner: Side | null;
  /** Solo: the single player has missed a day. */
  failed: boolean;
}

/** Who is out, who missed first and who is left in an escalation challenge. */
export function escalationOutcome(c: Challenge, today = todayKey()): EscalationOutcome {
  const enabled = escalationEnabled(c);
  const ids = participantIds(c);
  const solo = ids.length === 1;
  const misses: EscalationMiss[] = [];
  if (enabled) {
    for (const side of ids) {
      const missed = escalationMissedDays(c, side, today);
      if (missed.length > 0) {
        misses.push({ side, day: missed[0], dayNumber: escalationDayNumber(c, missed[0]) });
      }
    }
  }
  misses.sort((a, b) => a.day.localeCompare(b.day) || ids.indexOf(a.side) - ids.indexOf(b.side));
  const firstOutDay = misses.length > 0 ? misses[0].day : null;
  const firstOut = firstOutDay ? misses.filter((m) => m.day === firstOutDay).map((m) => m.side) : [];
  const out = misses.map((m) => m.side);
  const alive = ids.filter((id) => !out.includes(id));
  const decided = enabled && misses.length > 0 && alive.length <= 1;
  let winner: Side | null = null;
  if (enabled && !solo && decided) {
    if (alive.length === 1) winner = alive[0];
    else {
      // Everyone is out: the player who lasted longest wins. A tie on the latest miss has no winner.
      const lastDay = misses[misses.length - 1].day;
      const last = misses.filter((m) => m.day === lastDay);
      if (last.length === 1) winner = last[0].side;
    }
  }
  return {
    enabled,
    solo,
    out,
    misses,
    firstOut,
    firstOutDay,
    firstOutDayNumber: firstOutDay ? escalationDayNumber(c, firstOutDay) : null,
    alive,
    decided,
    winner,
    failed: solo && out.length > 0,
  };
}

/** Current streak of reached days. 0 before the start, after a missed day and on a skipped today. */
export function escalationStreak(c: Challenge, side: Side, today = todayKey()): number {
  if (!c.escalation) return 0;
  const evalDay = escalationEvalDay(c, today);
  if (evalDay < c.startDate) return 0;
  if (escalationMissedDays(c, side, today).length > 0) return 0;
  const last = escalationLastDay(c);
  const end = evalDay > last ? last : evalDay;
  // Today is still open: without the goal reached yet the streak ends yesterday.
  const cursorStart = end === evalDay && !escalationDayDone(c, side, end) ? addDays(end, -1) : end;
  let count = 0;
  let cursor = cursorStart;
  let guard = 0;
  while (cursor >= c.startDate && guard < 4000) {
    guard += 1;
    if (!escalationDayDone(c, side, cursor)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Longest run of consecutive reached days up to the evaluation day. */
export function escalationBestStreak(c: Challenge, side: Side, today = todayKey()): number {
  if (!c.escalation) return 0;
  const evalDay = escalationEvalDay(c, today);
  if (evalDay < c.startDate) return 0;
  const last = escalationLastDay(c);
  const end = evalDay > last ? last : evalDay;
  let best = 0;
  let run = 0;
  let guard = 0;
  for (let day = c.startDate; day <= end && guard < 4000; day = addDays(day, 1)) {
    guard += 1;
    run = escalationDayDone(c, side, day) ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

/** Days of the plan reached up to the evaluation day. */
export function escalationDoneDays(c: Challenge, side: Side, today = todayKey()): number {
  if (!c.escalation) return 0;
  const evalDay = escalationEvalDay(c, today);
  if (evalDay < c.startDate) return 0;
  const last = escalationLastDay(c);
  const end = evalDay > last ? last : evalDay;
  let count = 0;
  let guard = 0;
  for (let day = c.startDate; day <= end && guard < 4000; day = addDays(day, 1)) {
    guard += 1;
    if (escalationDayDone(c, side, day)) count += 1;
  }
  return count;
}

export interface EscalationRankRow {
  id: Side;
  /** Days reached. */
  value: number;
  /** 1-based place. Ties share the same rank. */
  rank: number;
}

/** Participants ordered by days reached, best first. */
export function escalationRanking(c: Challenge, today = todayKey()): EscalationRankRow[] {
  const ids = participantIds(c);
  const values = ids.map((id) => ({ id, value: escalationDoneDays(c, id, today) }));
  values.sort((a, b) => b.value - a.value || ids.indexOf(a.id) - ids.indexOf(b.id));
  const rows: EscalationRankRow[] = [];
  values.forEach((row, i) => {
    const rank = i > 0 && row.value === values[i - 1].value ? rows[i - 1].rank : i + 1;
    rows.push({ id: row.id, value: row.value, rank });
  });
  return rows;
}
