import { dayKey, daysBetween, monthName, todayKey } from './date';
import { countsAsTrackerLog } from './clips';
import { loc, Translate } from './i18n';
import { livesEnabled } from './lives';
import { ME, participantIds, playerName } from './players';
import { trackerRefDay } from './trackerHistory';
import { Challenge, Lang, Side } from './types';

/** Monthly review of one challenge: achieved days, lives, best streak, trackers. */
export interface RecapMonth {
  /** YYYY-MM */
  key: string;
  year: number;
  /** 0-based month. */
  month: number;
}

export interface RecapTracker {
  names: string[];
  count: number;
  allEqual: boolean;
  /** Ready to show, e.g. "Du (8 Einträge)" or "Gleichstand (2 Einträge)". */
  text: string;
}

export interface MonthlyRecap {
  month: RecapMonth;
  label: string;
  from: string;
  to: string;
  achievedDays: number;
  bestStreak: number;
  livesOn: boolean;
  livesLost: number;
  livesRegained: number;
  entries: number;
  strong: RecapTracker | null;
  weak: RecapTracker | null;
  summary: string;
  shareText: string;
}

function monthOfDay(day: string): RecapMonth {
  return {
    key: day.slice(0, 7),
    year: Number(day.slice(0, 4)),
    month: Number(day.slice(5, 7)) - 1,
  };
}

function addMonth(m: RecapMonth, delta: number): RecapMonth {
  const d = new Date(m.year, m.month + delta, 1, 12);
  return { key: dayKey(d).slice(0, 7), year: d.getFullYear(), month: d.getMonth() };
}

/** First and last day of a calendar month. */
export function recapMonthRange(m: RecapMonth): { from: string; to: string } {
  return {
    from: dayKey(new Date(m.year, m.month, 1, 12)),
    to: dayKey(new Date(m.year, m.month + 1, 0, 12)),
  };
}

/** Months a challenge can show a review for, oldest first. */
export function recapMonths(
  challenge: Challenge,
  today = todayKey(),
): { months: RecapMonth[]; defaultKey: string } {
  const startM = monthOfDay(challenge.startDate);
  const endM = monthOfDay(trackerRefDay(challenge, today));
  const months: RecapMonth[] = [];
  let cur = startM;
  let guard = 0;
  while (
    (cur.year < endM.year || (cur.year === endM.year && cur.month <= endM.month)) &&
    guard < 240
  ) {
    guard += 1;
    months.push(cur);
    cur = addMonth(cur, 1);
  }
  if (months.length === 0) months.push(endM);
  return { months, defaultKey: months[months.length - 1].key };
}

function joinNames(names: string[], and: string): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`;
}

export function buildMonthlyRecap(
  challenge: Challenge,
  monthKey: string,
  lang: Lang,
  meName: string,
  t: Translate,
  today = todayKey(),
): MonthlyRecap {
  const month = monthOfDay(`${monthKey.slice(0, 7)}-01`);
  const label = `${monthName(month.month, lang)} ${month.year}`;
  const range = recapMonthRange(month);
  const ref = trackerRefDay(challenge, today);
  const from = range.from < challenge.startDate ? challenge.startDate : range.from;
  const to = range.to > ref ? ref : range.to;
  const valid = from <= to;
  const inScope = (day: string) => valid && day >= from && day <= to;

  const ids = participantIds(challenge);
  const nameOf = (side: Side) => (side === ME ? t('you') : playerName(challenge, side, meName));
  const checklist = challenge.tracking === 'checklist';

  const entriesBySide: Record<Side, number> = {};
  for (const id of ids) entriesBySide[id] = 0;
  const myDays = new Set<string>();
  let entries = 0;
  for (const log of challenge.logs) {
    if (!inScope(log.day)) continue;
    if (!(log.side in entriesBySide)) continue;
    if (!countsAsTrackerLog(challenge, log)) continue;
    if (checklist) {
      const hasTask = (log.taskIds?.length ?? 0) > 0;
      if (!hasTask && !log.photo && !log.video) continue;
    }
    entriesBySide[log.side] += 1;
    if (log.side === ME) {
      myDays.add(log.day);
      entries += 1;
    }
  }

  const days = [...myDays].sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of days) {
    run = prev && daysBetween(prev, day) === 1 ? run + 1 : 1;
    if (run > bestStreak) bestStreak = run;
    prev = day;
  }
  const achievedDays = days.length;

  const livesOn = livesEnabled(challenge);
  let livesLost = 0;
  let livesRegained = 0;
  if (livesOn) {
    for (const loss of challenge.lifeLosses ?? []) {
      const day = dayKey(new Date(loss.at));
      if (!inScope(day)) continue;
      if (loss.side === ME) livesLost += 1;
      else livesRegained += 1;
    }
  }

  const entryText = (n: number) => (n === 1 ? t('weeklyEntryOne') : t('weeklyEntries', { n }));
  const makeTracker = (count: number): RecapTracker => {
    const names = ids.filter((id) => entriesBySide[id] === count).map(nameOf);
    const allEqual = names.length === ids.length;
    const title = allEqual ? t('recapAllEqual') : joinNames(names, t('recapAnd'));
    return {
      names: allEqual ? [] : names,
      count,
      allEqual,
      text: `${title} (${entryText(count)})`,
    };
  };
  const totalEntries = ids.reduce((n, id) => n + entriesBySide[id], 0);
  let strong: RecapTracker | null = null;
  let weak: RecapTracker | null = null;
  if (totalEntries > 0) {
    const counts = ids.map((id) => entriesBySide[id]);
    strong = makeTracker(Math.max(...counts));
    weak = makeTracker(Math.min(...counts));
  }

  const daysText = achievedDays === 1 ? t('recapDaysOne') : t('recapDaysMany', { n: achievedDays });
  const streakText = bestStreak === 1 ? t('streakDayOne') : t('streakDays', { n: bestStreak });
  const lostText = livesLost === 1 ? t('recapLifeLostOne') : t('recapLifeLostMany', { n: livesLost });
  const regainedText =
    livesRegained === 1
      ? t('recapLifeRegainedOne')
      : t('recapLifeRegainedMany', { n: livesRegained });
  const livesClause = livesOn ? `${lostText}, ${regainedText}, ` : '';

  let summary: string;
  if (strong && weak) {
    summary = t('recapSummary', {
      month: label,
      days: daysText,
      lives: livesClause,
      streak: streakText,
      strong: strong.text,
      weak: weak.text,
    });
  } else {
    summary = t('recapSummaryEmpty', { month: label });
  }

  const title = loc(challenge.title, lang);
  const lines = [
    t('recapShareHeader', { title, month: label }),
    summary,
    t('recapStatDays', { value: String(achievedDays) }),
  ];
  if (livesOn) {
    lines.push(
      t('recapStatLives', { value: t('recapLivesPair', { lost: livesLost, regained: livesRegained }) }),
    );
  }
  lines.push(t('recapStatStreak', { value: streakText }));
  lines.push(t('recapStatStrong', { value: strong ? strong.text : '–' }));
  lines.push(t('recapStatWeak', { value: weak ? weak.text : '–' }));

  return {
    month,
    label,
    from,
    to,
    achievedDays,
    bestStreak,
    livesOn,
    livesLost,
    livesRegained,
    entries,
    strong,
    weak,
    summary,
    shareText: lines.join('\n'),
  };
}
