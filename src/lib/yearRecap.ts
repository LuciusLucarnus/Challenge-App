import { longestDayStreak } from './date';
import { countsAsTrackerLog } from './clips';
import { ME } from './players';
import { Challenge } from './types';

export interface YearRecap {
  year: number;
  /** All entries of all challenges in this calendar year. */
  totalEntries: number;
  /** Longest run of consecutive days with an own entry in this year. */
  longestStreak: number;
  /** Challenge with the most entries in this year. Null for empty years. */
  mostActive: { challenge: Challenge; count: number } | null;
  /** Month (0 = January) with the most entries in this year. */
  bestMonth: { month: number; count: number } | null;
}

/**
 * Year in review for a calendar year. Empty years return zeros and nulls;
 * callers show an empty hint instead of rendering those numbers.
 */
export function yearRecapOf(challenges: Challenge[], year: number): YearRecap {
  const prefix = `${year}-`;
  let totalEntries = 0;
  const ownDays = new Set<string>();
  const byChallenge = new Map<string, number>();
  const byMonth = new Array<number>(12).fill(0);

  for (const challenge of challenges) {
    for (const log of challenge.logs) {
      if (!log.day.startsWith(prefix)) continue;
      if (!countsAsTrackerLog(challenge, log)) continue;
      totalEntries += 1;
      byChallenge.set(challenge.id, (byChallenge.get(challenge.id) ?? 0) + 1);
      const month = Number(log.day.slice(5, 7)) - 1;
      if (month >= 0 && month < 12) byMonth[month] += 1;
      if (log.side === ME) ownDays.add(log.day);
    }
  }

  const longestStreak = longestDayStreak(ownDays);

  let mostActive: YearRecap['mostActive'] = null;
  for (const challenge of challenges) {
    const count = byChallenge.get(challenge.id) ?? 0;
    if (count > 0 && (!mostActive || count > mostActive.count)) {
      mostActive = { challenge, count };
    }
  }

  let bestMonth: YearRecap['bestMonth'] = null;
  for (let month = 0; month < 12; month++) {
    const count = byMonth[month];
    if (count > 0 && (!bestMonth || count > bestMonth.count)) {
      bestMonth = { month, count };
    }
  }

  return { year, totalEntries, longestStreak, mostActive, bestMonth };
}
