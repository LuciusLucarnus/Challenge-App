import { livesEnabled, remainingLives } from './lives';
import { ME } from './players';
import { bestStreakOf } from './scoring';
import { ownEntryDays } from './trackerHistory';
import { Challenge } from './types';

/** Final stats of a challenge in the archive: days, lives, record. */
export interface ArchiveSummary {
  /** Own days with an entry. */
  days: number;
  livesOn: boolean;
  livesRemaining: number;
  livesTotal: number;
  /** Longest own streak of consecutive entry days. */
  record: number;
}

export function archiveSummary(challenge: Challenge): ArchiveSummary {
  const livesOn = livesEnabled(challenge);
  return {
    days: ownEntryDays(challenge, ME).length,
    livesOn,
    livesRemaining: livesOn ? remainingLives(challenge, ME) : 0,
    livesTotal: challenge.lives?.start ?? 0,
    record: bestStreakOf(challenge, ME),
  };
}

/** Archived challenges, newest archive entry first. */
export function archivedChallenges(challenges: Challenge[]): Challenge[] {
  return challenges
    .filter((c) => c.status === 'finished' && !!c.archivedAt)
    .sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
}
