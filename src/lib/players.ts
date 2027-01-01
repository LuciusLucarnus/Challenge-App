import type { Challenge, Rival, Side } from './types';

export const ME: Side = 'me';
export const FIRST_RIVAL: Side = 'rival';
/** Total players allowed in a group challenge (local player included). */
export const MAX_PLAYERS = 6;
/** Extra players that can be added on top of the local player and the first rival. */
export const MAX_EXTRA_RIVALS = MAX_PLAYERS - 2;

/** True for a solo challenge: the local player is the only participant. */
export function isSoloChallenge(c: Challenge): boolean {
  return c.solo === true;
}

/** All opponents. Classic 1v1 duels have no rivals list and use the rivalName. */
export function rivalsOf(c: Challenge): Rival[] {
  if (isSoloChallenge(c)) return [];
  if (c.rivals && c.rivals.length > 0) return c.rivals;
  return [{ id: FIRST_RIVAL, name: c.rivalName }];
}

export function isGroupChallenge(c: Challenge): boolean {
  return rivalsOf(c).length >= 2;
}

export function participantIds(c: Challenge): Side[] {
  return [ME, ...rivalsOf(c).map((r) => r.id)];
}

export function playerCount(c: Challenge): number {
  return 1 + rivalsOf(c).length;
}

/** Name of a participant. The local player uses the current profile name. */
export function playerName(c: Challenge, side: Side, meName: string): string {
  if (side === ME) return meName;
  return rivalsOf(c).find((r) => r.id === side)?.name ?? c.rivalName;
}

/** Like playerName, but the local player is shown as "Du" / "You". */
export function playerLabel(
  c: Challenge,
  side: Side,
  meName: string,
  youLabel: string,
): string {
  return side === ME ? youLabel : playerName(c, side, meName);
}

export function opponentNames(c: Challenge): string[] {
  return rivalsOf(c).map((r) => r.name);
}

export function isParticipant(c: Challenge, side: Side): boolean {
  return side === ME || rivalsOf(c).some((r) => r.id === side);
}

/**
 * Default reviewer of an entry: the local player reviews entries of others,
 * and the first opponent reviews entries of the local player. In the
 * prototype every side can still be reviewed by tapping.
 */
export function defaultReviewer(c: Challenge, author: Side): Side {
  if (author !== ME) return ME;
  return rivalsOf(c)[0]?.id ?? ME;
}
