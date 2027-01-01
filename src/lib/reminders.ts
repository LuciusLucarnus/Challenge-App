import { ReminderSyncPayload } from './reminderTime';

export {
  DEFAULT_REMINDER_TIME,
  isValidReminderTime,
  parseReminderTime,
  REMINDER_TIME_PRESETS,
  reminderTimeOf,
} from './reminderTime';
export type {
  ReminderItem,
  ReminderPermission,
  ReminderSyncPayload,
  WeeklyReminderItem,
} from './reminderTime';

/** Web has no local notification scheduler. Everything degrades honestly. */
export const remindersSupported: boolean = false;

export async function getReminderPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  return 'unavailable';
}

export async function requestReminderPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  return 'unavailable';
}

export async function syncReminders(
  _payload: ReminderSyncPayload,
): Promise<{ ok: boolean; scheduled: number }> {
  return { ok: true, scheduled: 0 };
}

/** Native notifications can open a route when tapped. Web has none. */
export function subscribeReminderResponses(_onUrl: (url: string) => void): () => void {
  return () => {};
}
