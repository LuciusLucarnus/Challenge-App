import { participantIds } from './players';
import type { Challenge, Side } from './types';

export const MIN_LIVES = 1;
export const MAX_LIVES = 10;
export const DEFAULT_LIVES = 3;

/** True when the challenge plays with lives and has forbidden actions. */
export function livesEnabled(c: Challenge): boolean {
  return !!c.lives && c.lives.triggers.length > 0;
}

/** Remaining lives of one participant. Clamped at 0. */
export function remainingLives(c: Challenge, side: Side): number {
  if (!c.lives) return 0;
  const lost = (c.lifeLosses ?? []).filter((l) => l.side === side).length;
  return Math.max(0, c.lives.start - lost);
}

/** Participants without lives left. */
export function lostSides(c: Challenge): Side[] {
  if (!livesEnabled(c)) return [];
  return participantIds(c).filter((side) => remainingLives(c, side) <= 0);
}

export function isSideLost(c: Challenge, side: Side): boolean {
  return livesEnabled(c) && remainingLives(c, side) <= 0;
}

export interface LivesOutcome {
  enabled: boolean;
  /** True as soon as at least one participant has 0 lives. */
  decided: boolean;
  lost: Side[];
  /** The only participant left with lives, or null in groups or ties. */
  winner: Side | null;
}

/**
 * Winner by lives. At 0 lives the challenge is lost for that side; the
 * progress totals stay untouched.
 */
export function livesDecided(c: Challenge): LivesOutcome {
  const enabled = livesEnabled(c);
  const lost = enabled ? lostSides(c) : [];
  if (lost.length === 0) return { enabled, decided: false, lost, winner: null };
  const left = participantIds(c).filter((side) => !lost.includes(side));
  return { enabled, decided: true, lost, winner: left.length === 1 ? left[0] : null };
}
