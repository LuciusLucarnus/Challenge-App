import * as Notifications from 'expo-notifications';
import {
  AndroidImportance,
  IosAuthorizationStatus,
} from 'expo-notifications';
import { Platform } from 'react-native';
import {
  parseReminderTime,
  ReminderPermission,
  ReminderSyncPayload,
} from './reminderTime';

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

/** Local notifications work on iOS and Android (also in Expo Go). */
export const remindersSupported: boolean = true;

const CHANNEL_ID = 'reminders';
const REMINDER_PREFIX = 'duell-reminder-';
const WEEKLY_PREFIX = 'duell-weekly-';

let handlerSet = false;

function ensureHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Erinnerungen',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

function grantedOf(status: Notifications.NotificationPermissionsStatus): boolean {
  return (
    status.granted ||
    status.ios?.status === IosAuthorizationStatus.PROVISIONAL
  );
}

/** Only checks the current permission, never prompts. */
export async function getReminderPermission(): Promise<ReminderPermission> {
  try {
    ensureHandler();
    const status = await Notifications.getPermissionsAsync();
    return grantedOf(status) ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/** Creates the Android channel and asks the system for permission. */
export async function requestReminderPermission(): Promise<ReminderPermission> {
  try {
    ensureHandler();
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    if (grantedOf(current)) return 'granted';
    if (current.canAskAgain === false) return 'denied';
    const next = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return grantedOf(next) ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/**
 * Replaces all scheduled Duell reminders (daily per challenge plus the
 * Sunday weekly review) with the given payload. Without permission or with
 * an empty payload every Duell reminder is removed. Calls run one after
 * another so rapid state changes cannot interleave.
 */
export function syncReminders(
  payload: ReminderSyncPayload,
): Promise<{ ok: boolean; scheduled: number }> {
  const run = queue.then(
    () => syncNow(payload),
    () => syncNow(payload),
  );
  queue = run.catch(() => undefined);
  return run;
}

let queue: Promise<unknown> = Promise.resolve();

function isDuellReminder(request: Notifications.NotificationRequest): boolean {
  const kind = request.content.data?.kind;
  return (
    request.identifier.startsWith(REMINDER_PREFIX) ||
    request.identifier.startsWith(WEEKLY_PREFIX) ||
    kind === 'duell-reminder' ||
    kind === 'duell-weekly'
  );
}

async function syncNow(
  payload: ReminderSyncPayload,
): Promise<{ ok: boolean; scheduled: number }> {
  try {
    ensureHandler();
    const status = await Notifications.getPermissionsAsync();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      if (isDuellReminder(notification)) {
        await Notifications.cancelScheduledNotificationAsync(
          notification.identifier,
        );
      }
    }
    const { daily, weekly } = payload;
    if (!grantedOf(status) || (daily.length === 0 && !weekly)) {
      return { ok: true, scheduled: 0 };
    }
    await ensureChannel();
    let count = 0;
    for (const item of daily) {
      const { hour, minute } = parseReminderTime(item.time);
      const trigger: Notifications.NotificationTriggerInput =
        Platform.OS === 'android'
          ? {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour,
              minute,
              channelId: CHANNEL_ID,
            }
          : {
              type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
              repeats: true,
              hour,
              minute,
            };
      await Notifications.scheduleNotificationAsync({
        identifier: `${REMINDER_PREFIX}${item.id}`,
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: { kind: 'duell-reminder', challengeId: item.id },
        },
        trigger,
      });
      count += 1;
    }
    if (weekly) {
      const { hour, minute } = parseReminderTime(weekly.time);
      // WEEKLY counts 1 = Sunday on Android; iOS uses the same numbering in
      // its calendar trigger.
      const trigger: Notifications.NotificationTriggerInput =
        Platform.OS === 'android'
          ? {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday: weekly.weekday,
              hour,
              minute,
              channelId: CHANNEL_ID,
            }
          : {
              type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
              repeats: true,
              weekday: weekly.weekday,
              hour,
              minute,
            };
      await Notifications.scheduleNotificationAsync({
        identifier: `${WEEKLY_PREFIX}review`,
        content: {
          title: weekly.title,
          body: weekly.body,
          sound: 'default',
          data: { kind: 'duell-weekly', url: weekly.url },
        },
        trigger,
      });
      count += 1;
    }
    return { ok: true, scheduled: count };
  } catch {
    return { ok: false, scheduled: 0 };
  }
}

/**
 * Calls `onUrl` with the route stored on a tapped Duell notification. Covers
 * both a cold start and taps while the app is open.
 */
export function subscribeReminderResponses(onUrl: (url: string) => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const data = response.notification.request.content.data as
      | { url?: unknown }
      | undefined;
    if (data && typeof data.url === 'string' && data.url) onUrl(data.url);
  };
  void Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}
