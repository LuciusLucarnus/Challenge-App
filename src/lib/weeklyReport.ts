import { addDays, daysBetween, todayKey } from './date';
import { countsAsTrackerLog } from './clips';
import { loc } from './i18n';
import type { Translate } from './i18n';
import { ME } from './players';
import { startOfWeek } from './scoring';
import { buildChallengeSeries, longestRunOfDays } from './series';
import type { SeriesComeback } from './series';
import { validTaskIds } from './tracking';
import type { Challenge, Lang } from './types';

/** Weekly review: completed days, best challenge, longest series and comebacks. */
export interface WeekRange {
  /** Monday, YYYY-MM-DD. */
  start: string;
  /** Sunday, YYYY-MM-DD. */
  end: string;
}

export function weekRangeOf(day: string): WeekRange {
  const start = startOfWeek(day);
  return { start, end: addDays(start, 6) };
}

export function shiftWeek(range: WeekRange, deltaWeeks: number): WeekRange {
  const start = addDays(range.start, deltaWeeks * 7);
  return { start, end: addDays(start, 6) };
}

export interface WeeklyChallengeRow {
  challenge: Challenge;
  /** Own days in this week on which the daily goal was reached. */
  days: number;
  /** Own entries in this week. */
  entries: number;
  currentSeries: number;
  bestSeries: number;
  /** Latest comeback attempt inside this week, if any. */
  comeback: SeriesComeback | null;
}

export interface WeeklyComeback {
  day: string;
  gap: number;
  challenge: Challenge;
}

export interface WeeklyBest {
  challenge: Challenge;
  days: number;
  entries: number;
}

export interface WeeklyReport {
  start: string;
  end: string;
  /** Days of the week that have already started. */
  elapsedDays: number;
  isCurrent: boolean;
  /** Distinct days of the week with the goal reached in at least one challenge. */
  achievedDays: number;
  achievedDayList: string[];
  /** Longest run of consecutive completed days inside the week. */
  longestSeries: number;
  /** Own entries in the week. */
  entries: number;
  bestChallenge: WeeklyBest | null;
  comebacks: WeeklyComeback[];
  /** Challenges with activity in this week, strongest first. */
  rows: WeeklyChallengeRow[];
}

function countWeekEntries(c: Challenge, start: string, end: string, today: string): number {
  let n = 0;
  for (const l of c.logs) {
    if (l.side !== ME) continue;
    if (l.day < start || l.day > end || l.day > today) continue;
    if (l.day < c.startDate || l.day > c.endDate) continue;
    if (!countsAsTrackerLog(c, l)) continue;
    if (
      c.tracking === 'checklist' &&
      validTaskIds(c, l.taskIds).length === 0 &&
      !l.photo &&
      !l.video
    ) {
      continue;
    }
    n += 1;
  }
  return n;
}

export function buildWeeklyReport(
  challenges: Challenge[],
  range: WeekRange,
  today = todayKey(),
): WeeklyReport {
  const { start, end } = range;
  const cap = today < end ? today : end;
  const isCurrent = today >= start && today <= end;
  const elapsedDays = start > today ? 0 : Math.max(0, daysBetween(start, cap) + 1);

  const overallDays = new Set<string>();
  const rows: WeeklyChallengeRow[] = [];
  const comebacks: WeeklyComeback[] = [];
  let entries = 0;

  for (const c of challenges) {
    if (c.startDate > cap) continue;
    const series = buildChallengeSeries(c, ME, today);
    const weekDays = series.days.filter((d) => d >= start && d <= end && d <= today);
    const weekEntries = countWeekEntries(c, start, end, today);
    if (weekDays.length === 0 && weekEntries === 0) continue;
    for (const d of weekDays) overallDays.add(d);
    entries += weekEntries;
    const weekComebacks = series.comebacks.filter(
      (cb) => cb.day >= start && cb.day <= end && cb.day <= today,
    );
    for (const cb of weekComebacks) {
      comebacks.push({ day: cb.day, gap: cb.gap, challenge: c });
    }
    rows.push({
      challenge: c,
      days: weekDays.length,
      entries: weekEntries,
      currentSeries: series.current,
      bestSeries: series.best,
      comeback: weekComebacks.length > 0 ? weekComebacks[weekComebacks.length - 1] : null,
    });
  }

  rows.sort((a, b) => b.days - a.days || b.entries - a.entries);
  comebacks.sort((a, b) => a.day.localeCompare(b.day));

  const achievedDayList = [...overallDays].sort();
  const bestRow = rows.find((r) => r.days > 0) ?? rows.find((r) => r.entries > 0) ?? null;

  return {
    start,
    end,
    elapsedDays,
    isCurrent,
    achievedDays: achievedDayList.length,
    achievedDayList,
    longestSeries: longestRunOfDays(achievedDayList),
    entries,
    bestChallenge: bestRow
      ? { challenge: bestRow.challenge, days: bestRow.days, entries: bestRow.entries }
      : null,
    comebacks,
    rows,
  };
}

export interface WeeklyNotificationText {
  title: string;
  body: string;
}

/** Title and body of the Sunday notification, calculated from the current week. */
export function weeklyNotificationText(
  challenges: Challenge[],
  lang: Lang,
  t: Translate,
  today = todayKey(),
): WeeklyNotificationText {
  const report = buildWeeklyReport(challenges, weekRangeOf(today), today);
  const title = t('weeklyNotifyTitle');
  if (!report.bestChallenge) {
    return { title, body: t('weeklyNotifyEmpty') };
  }
  const days =
    report.achievedDays === 1
      ? t('weeklyNotifyDayOne')
      : t('weeklyNotifyDays', { n: report.achievedDays });
  const best = loc(report.bestChallenge.challenge.title, lang);
  const series =
    report.longestSeries === 1
      ? t('streakDayOne')
      : t('streakDays', { n: report.longestSeries });
  return { title, body: t('weeklyNotifyBody', { days, best, series }) };
}
