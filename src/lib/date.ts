import type { Lang } from './types';

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayKey(): string {
  return dayKey(new Date());
}

/** Local noon avoids daylight-saving surprises when doing day math. */
export function parseDay(key: string, hour = 12, minute = 0): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, hour, minute, 0, 0);
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseDay(fromKey);
  const b = parseDay(toKey);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function isoAt(day: string, hour: number, minute = 0): string {
  return parseDay(day, hour, minute).toISOString();
}

const MONTHS: Record<Lang, string[]> = {
  de: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const MONTHS_LONG: Record<Lang, string[]> = {
  de: [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

/** Full month name for a 0-based month index. */
export function monthName(monthIndex: number, lang: Lang): string {
  const list = MONTHS_LONG[lang];
  return list[((monthIndex % 12) + 12) % 12];
}

/** Short month name for a 0-based month index. */
export function monthShort(monthIndex: number, lang: Lang): string {
  const list = MONTHS[lang];
  return list[((monthIndex % 12) + 12) % 12];
}

/** Compact day label for chart axes, e.g. "16.12." (de) or "Dec 16" (en). */
export function shortDay(day: string, lang: Lang): string {
  const d = parseDay(day);
  return lang === 'de'
    ? `${d.getDate()}.${d.getMonth() + 1}.`
    : `${MONTHS.en[d.getMonth()]} ${d.getDate()}`;
}

/** Longest run of consecutive calendar days in a set of day keys. */
export function longestDayStreak(days: Iterable<string>): number {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...new Set(days)].sort()) {
    run = prev !== null && daysBetween(prev, day) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return best;
}

export function formatDay(day: string, lang: Lang): string {
  const d = parseDay(day);
  return lang === 'de'
    ? `${d.getDate()}. ${MONTHS.de[d.getMonth()]}`
    : `${MONTHS.en[d.getMonth()]} ${d.getDate()}`;
}

export function formatFullDate(day: string, lang: Lang): string {
  const d = parseDay(day);
  if (lang === 'de') {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}.${mm}.${d.getFullYear()}`;
  }
  return `${MONTHS.en[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function feedDayLabel(day: string, lang: Lang, today = todayKey()): string {
  if (day === today) return lang === 'de' ? 'Heute' : 'Today';
  if (day === addDays(today, -1)) return lang === 'de' ? 'Gestern' : 'Yesterday';
  const d = parseDay(day);
  const t = parseDay(today);
  if (d.getFullYear() === t.getFullYear()) return formatDay(day, lang);
  return lang === 'de'
    ? `${d.getDate()}. ${MONTHS.de[d.getMonth()]} ${d.getFullYear()}`
    : `${MONTHS.en[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
