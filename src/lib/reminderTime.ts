/** Shared reminder helpers that are safe on every platform. */

import { todayKey } from './date';

export const DEFAULT_REMINDER_TIME = '19:30';
export const REMINDER_TIME_PRESETS = ['18:00', '19:30', '20:30'];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ReminderPermission = 'granted' | 'denied' | 'unavailable';

export interface ReminderItem {
  /** Challenge id. */
  id: string;
  title: string;
  body: string;
  /** HH:MM, local time. */
  time: string;
}

export function isValidReminderTime(value: string): boolean {
  return TIME_RE.test(value);
}

/** Reminder time of a challenge, falling back to the default 19:30. */
export function reminderTimeOf(challenge: { reminderTime?: string }): string {
  const time = challenge.reminderTime;
  return time && TIME_RE.test(time) ? time : DEFAULT_REMINDER_TIME;
}

export function parseReminderTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':');
  return { hour: Number(h), minute: Number(m) };
}

/** Weekly review reminder: Sunday evening with the numbers of the week. */
export interface WeeklyReminderItem {
  title: string;
  body: string;
  /** HH:MM, local time. */
  time: string;
  /** Weekday in expo-notifications numbering (1 = Sunday). */
  weekday: number;
  /** App route opened when the notification is tapped. */
  url: string;
}

export interface ReminderSyncPayload {
  daily: ReminderItem[];
  weekly: WeeklyReminderItem | null;
}

/** Active challenges with reminders on whose start date has come. */
export function dueReminderChallenges<
  T extends { status: string; reminderEnabled?: boolean; startDate: string },
>(challenges: T[], today = todayKey()): T[] {
  return challenges.filter(
    (c) => c.status === 'active' && c.reminderEnabled === true && c.startDate <= today,
  );
}
