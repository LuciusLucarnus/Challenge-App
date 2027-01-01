import { usesClipTracker } from './clips';
import type { Challenge, Log, LogMedia, ProofLevel, Side, TrackingKind } from './types';

export const TRACKING_KINDS: TrackingKind[] = ['sum', 'best', 'checklist'];
export const PROOF_LEVELS: ProofLevel[] = ['none', 'optional', 'required'];

/** Value of one regular entry in the challenge's unit. */
export function entryValue(c: Challenge, log: Log): number {
  if (c.type === 'points') return log.points ?? log.amount ?? 0;
  return log.amount ?? log.points ?? 0;
}

export function hasMedia(log: Log | null | undefined): boolean {
  return !!log && (!!log.photo || !!log.video);
}

export function mediaOf(log: Log | null | undefined): LogMedia | undefined {
  if (!log) return undefined;
  if (!log.photo && !log.video) return undefined;
  return { photo: log.photo, video: log.video };
}

/**
 * Best value of a list: highest, or lowest for "lower wins". Entries without
 * a positive value never become the best value.
 */
export function bestOf(values: number[], higherWins: boolean): number {
  let best = 0;
  for (const v of values) {
    if (!(v > 0)) continue;
    if (best === 0 || (higherWins ? v > best : v < best)) best = v;
  }
  return best;
}

/** Task ids of a checklist entry that still exist on the challenge. */
export function validTaskIds(c: Challenge, ids: string[] | undefined): string[] {
  if (!ids || ids.length === 0) return [];
  const known = new Set(c.tasks.map((t) => t.id));
  return Array.from(new Set(ids.filter((id) => known.has(id))));
}

/** The checklist entry of a player (the log that carries task ids), if any. */
export function checklistLogOf(c: Challenge, side: Side): Log | undefined {
  for (let i = c.logs.length - 1; i >= 0; i--) {
    const log = c.logs[i];
    if (log.side === side && log.taskIds !== undefined) return log;
  }
  return undefined;
}

/** All checklist tasks a player has ticked off. */
export function doneTaskIds(c: Challenge, side: Side): string[] {
  const done = new Set<string>();
  for (const log of c.logs) {
    if (log.side !== side || !log.taskIds) continue;
    for (const id of validTaskIds(c, log.taskIds)) done.add(id);
  }
  return Array.from(done);
}

export function doneCount(c: Challenge, side: Side): number {
  return doneTaskIds(c, side).length;
}

/** Points duels with the default tracking keep their daily check-in tasks. */
export function usesDailyTasks(c: Challenge): boolean {
  return c.tracking === 'sum' && c.type === 'points';
}

/** Penalty duels with the default tracking log penalties instead of values. */
export function usesPenaltySheet(c: Challenge): boolean {
  return c.tracking === 'sum' && c.type === 'penalty';
}

export function usesChecklist(c: Challenge): boolean {
  return c.tracking === 'checklist';
}

/** Everything else logs values through the entry sheet. */
export function usesValueSheet(c: Challenge): boolean {
  return (
    !usesChecklist(c) &&
    !usesDailyTasks(c) &&
    !usesPenaltySheet(c) &&
    !usesClipTracker(c)
  );
}

/**
 * Changes how entries count. Leaving the sum tracker drops clipCounts: clip
 * days only count when entries add up.
 */
export function withTrackingKind(c: Challenge, tracking: TrackingKind): Challenge {
  if (c.tracking === tracking) return c;
  const next = { ...c, tracking };
  if (tracking !== 'sum') delete next.clipCounts;
  return next;
}

/**
 * Who wins with a higher score. Sum + penalty keeps "fewer penalties wins",
 * checklists always favour the player with more ticked tasks.
 */
export function effectiveHigherWins(c: Challenge): boolean {
  if (c.tracking === 'checklist') return true;
  if (c.tracking === 'best') return c.higherWins;
  return c.type === 'penalty' ? false : c.higherWins;
}
