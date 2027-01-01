import { longestDayStreak } from './date';
import { countsAsTrackerLog } from './clips';
import { escalationDoneDays, escalationEnabled, escalationOutcome } from './escalation';
import { livesDecided } from './lives';
import { ME, rivalsOf } from './players';
import { computeStanding, higherWinsOf } from './scoring';
import type { Challenge, Log, Side } from './types';

/**
 * Head-to-head comparison of two players across all challenges they share.
 *
 * Inside a challenge a person is a `Side` (the local player is always `me`,
 * opponents have per-challenge ids). Across challenges the same person can
 * have different ids, so players are matched by name here: the local player
 * by the key `me`, everyone else by their trimmed, lower-cased name.
 */
export interface H2HPlayer {
  key: string;
  name: string;
}

const NAME_PREFIX = 'name:';

function nameKey(name: string): string {
  return NAME_PREFIX + name.trim().toLowerCase();
}

/** All known players: the local player first, then every opponent by name. */
export function h2hPlayers(challenges: Challenge[], meName: string): H2HPlayer[] {
  const players: H2HPlayer[] = [{ key: ME, name: meName }];
  const seen = new Set<string>();
  for (const c of challenges) {
    for (const r of rivalsOf(c)) {
      const key = nameKey(r.name);
      if (seen.has(key)) continue;
      seen.add(key);
      players.push({ key, name: r.name });
    }
  }
  return players;
}

export function h2hNameOf(players: H2HPlayer[], key: string, meName: string): string {
  const found = players.find((p) => p.key === key);
  if (found) return found.name;
  return key === ME ? meName : key.replace(NAME_PREFIX, '');
}

/** Side of a player inside one challenge, or null when they are not in it. */
export function sideInChallenge(c: Challenge, key: string): Side | null {
  if (key === ME) return ME;
  const wanted = key.startsWith(NAME_PREFIX)
    ? key.slice(NAME_PREFIX.length)
    : key.trim().toLowerCase();
  const rival = rivalsOf(c).find((r) => r.name.trim().toLowerCase() === wanted);
  return rival ? rival.id : null;
}

export interface H2HChallengeRow {
  challenge: Challenge;
  aSide: Side;
  bSide: Side;
  aValue: number;
  bValue: number;
  gap: number;
  leader: 'a' | 'b' | null;
}

export interface H2HMonth {
  /** 0 = January. */
  month: number;
  year: number;
  count: number;
}

export interface H2HResult {
  shared: H2HChallengeRow[];
  /** Shared challenges currently led (or won) by A / B. Ties in neither. */
  aWins: number;
  bWins: number;
  ties: number;
  /** Entries by A / B in shared challenges (the direct duel). */
  aEntries: number;
  bEntries: number;
  /** Longest run of consecutive days with an own entry in shared challenges. */
  aLongestStreak: number;
  bLongestStreak: number;
  /** Month with the most own entries in shared challenges. */
  aBestMonth: H2HMonth | null;
  bBestMonth: H2HMonth | null;
}

function bestMonthOf(logs: Log[]): H2HMonth | null {
  const counts = new Map<string, H2HMonth>();
  for (const log of logs) {
    const year = Number(log.day.slice(0, 4));
    const month = Number(log.day.slice(5, 7)) - 1;
    if (!Number.isFinite(year) || month < 0 || month > 11) continue;
    const k = `${year}-${month}`;
    const cur = counts.get(k) ?? { month, year, count: 0 };
    cur.count += 1;
    counts.set(k, cur);
  }
  let best: H2HMonth | null = null;
  for (const cur of counts.values()) {
    if (
      !best ||
      cur.count > best.count ||
      (cur.count === best.count &&
        (cur.year > best.year || (cur.year === best.year && cur.month > best.month)))
    ) {
      best = cur;
    }
  }
  return best;
}

/**
 * Compares player A and player B over every challenge that contains both.
 * Works for 1v1 and group challenges (only the two players are compared).
 */
export function buildH2H(
  challenges: Challenge[],
  meName: string,
  keyA: string,
  keyB: string,
): H2HResult {
  const shared: H2HChallengeRow[] = [];
  let aWins = 0;
  let bWins = 0;
  let ties = 0;
  const aLogs: Log[] = [];
  const bLogs: Log[] = [];

  if (keyA !== keyB) {
    for (const c of challenges) {
      const aSide = sideInChallenge(c, keyA);
      const bSide = sideInChallenge(c, keyB);
      if (!aSide || !bSide || aSide === bSide) continue;

      const standing = computeStanding(c);
      const outcome = livesDecided(c);
      const esc = escalationEnabled(c) ? escalationOutcome(c) : null;
      // Escalation challenges count days reached; the last one in wins.
      const aValue = esc ? escalationDoneDays(c, aSide) : standing.totals[aSide] ?? 0;
      const bValue = esc ? escalationDoneDays(c, bSide) : standing.totals[bSide] ?? 0;
      let leader: 'a' | 'b' | null = null;
      if (esc) {
        leader = esc.winner === aSide ? 'a' : esc.winner === bSide ? 'b' : null;
        if (!leader && !esc.decided) {
          // Still running: the player with more days leads.
          leader = aValue !== bValue ? (aValue > bValue ? 'a' : 'b') : null;
        }
      } else if (outcome.decided) {
        // Losing all lives decides the challenge, whatever the totals say.
        leader = outcome.winner === aSide ? 'a' : outcome.winner === bSide ? 'b' : null;
      } else if (standing.leader === aSide) leader = 'a';
      else if (standing.leader === bSide) leader = 'b';
      else if (aValue !== bValue) {
        leader = (higherWinsOf(c) ? aValue > bValue : aValue < bValue) ? 'a' : 'b';
      }
      if (leader === 'a') aWins += 1;
      else if (leader === 'b') bWins += 1;
      else ties += 1;

      shared.push({
        challenge: c,
        aSide,
        bSide,
        aValue,
        bValue,
        gap: Math.abs(aValue - bValue),
        leader,
      });

      for (const log of c.logs) {
        if (!countsAsTrackerLog(c, log)) continue;
        if (log.side === aSide) aLogs.push(log);
        else if (log.side === bSide) bLogs.push(log);
      }
    }
  }

  return {
    shared,
    aWins,
    bWins,
    ties,
    aEntries: aLogs.length,
    bEntries: bLogs.length,
    aLongestStreak: longestDayStreak(aLogs.map((l) => l.day)),
    bLongestStreak: longestDayStreak(bLogs.map((l) => l.day)),
    aBestMonth: bestMonthOf(aLogs),
    bBestMonth: bestMonthOf(bLogs),
  };
}
