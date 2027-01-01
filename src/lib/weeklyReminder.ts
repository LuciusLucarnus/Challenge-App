import { monthShort } from './date';
import { isValidReminderTime, parseReminderTime } from './reminderTime';
import { Lang } from './types';

/** Weekly review reminder on Sunday evening. Platform-safe helpers. */
export const DEFAULT_WEEKLY_REMINDER_TIME = '19:00';
export const WEEKLY_REMINDER_PRESETS = ['18:00', '19:00', '20:00'];
/** Sunday in the weekday numbering of expo-notifications (1 = Sunday). */
export const WEEKLY_REMINDER_WEEKDAY = 1;

/** Route the weekly notification opens. */
export const WEEKLY_REVIEW_ROUTE = '/weekly';

export function weeklyReminderTimeOf(state: { weeklyReminderTime?: string }): string {
  const time = state.weeklyReminderTime;
  return time && isValidReminderTime(time) ? time : DEFAULT_WEEKLY_REMINDER_TIME;
}

/**
 * Next Sunday at the given local time, strictly after `now`. When today is
 * Sunday and the time has not passed yet, it returns today.
 */
export function nextWeeklyReminderAt(now: Date, time: string): Date {
  const safe = isValidReminderTime(time) ? time : DEFAULT_WEEKLY_REMINDER_TIME;
  const { hour, minute } = parseReminderTime(safe);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  const daysUntilSunday = (7 - next.getDay()) % 7;
  next.setDate(next.getDate() + daysUntilSunday);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 7);
  return next;
}

const WEEKDAYS: Record<Lang, string[]> = {
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** e.g. "Sonntag, 3. Jan. 2027, 19:00" or "Sunday, Jan 3, 2027, 19:00". */
export function formatWeeklyReminderAt(date: Date, lang: Lang): string {
  const weekday = WEEKDAYS[lang][date.getDay()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const day = date.getDate();
  const month = monthShort(date.getMonth(), lang);
  const year = date.getFullYear();
  return lang === 'de'
    ? `${weekday}, ${day}. ${month} ${year}, ${hh}:${mm}`
    : `${weekday}, ${month} ${day}, ${year}, ${hh}:${mm}`;
}
