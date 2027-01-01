// Thin wrapper over expo-notifications for the daily reminder and repeating entries. Failures are logged, never thrown:
// a missed reminder must not break the app.
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { log } from '@/lib/debugLog';
import { localISODate } from '@/lib/time';

import { DEFAULT_REMINDER, type ReminderPrefs } from './plan';

const REMINDER = {
  prefix: 'reminder-',
  channelId: 'daily-reminder',
  channelName: 'Daily reminder',
};
/** Device-local preference (SecureStore), not synced: reminders belong to this phone. */
const PREFS_KEY = 'daily_reminder';

/** Show the reminder even if it fires while the app is open. Call once at startup. */
export function initNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

const setChannel = ({ channelId, channelName }: NotificationKind) =>
  Notifications.setNotificationChannelAsync(channelId, {
    name: channelName,
    // Re-exported via `export *`, which eslint-plugin-import can't follow; tsc confirms it exists.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });

/** Android 13+ only shows the permission prompt once a channel exists, so create it first. */
export async function ensurePermission(): Promise<boolean> {
  await setChannel(REMINDER);
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Ids start with `prefix`, so each kind is replaced without touching the others. */
interface NotificationKind {
  prefix: string;
  channelId: string;
  channelName: string;
}

interface Scheduled {
  id: string;
  date: Date;
  title: string;
  body: string;
}

/** Replaces everything scheduled for this kind. Does nothing without permission (never asks). */
export async function syncScheduled(kind: NotificationKind, items: Scheduled[]) {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(kind.prefix))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    if (!items.length || !(await Notifications.getPermissionsAsync()).granted) return;
    await setChannel(kind);
    await Promise.all(
      items.map(({ id, date, title, body }) =>
        Notifications.scheduleNotificationAsync({
          identifier: kind.prefix + id,
          content: { title, body },
          // 'bestEffort' (default) needs no exact-alarm permission; a few minutes late is fine.
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: kind.channelId,
          },
        }),
      ),
    );
  } catch (e) {
    log.error(`sync ${kind.channelId} failed`, e);
  }
}

export const syncReminders = (dates: Date[]) =>
  syncScheduled(
    REMINDER,
    dates.map((date) => ({
      id: localISODate(date),
      date,
      title: 'Nothing logged today',
      body: 'Hold the mic and say what you spent, e.g. "200 for petrol from cash".',
    })),
  );

interface ReminderState extends ReminderPrefs {
  loaded: boolean;
  set: (prefs: ReminderPrefs) => void;
}

export const useReminderPrefs = create<ReminderState>()((set) => ({
  ...DEFAULT_REMINDER,
  loaded: false,
  set: (prefs) => {
    set(prefs);
    SecureStore.setItemAsync(PREFS_KEY, JSON.stringify(prefs)).catch((e) =>
      log.error('save reminder prefs failed', e),
    );
  },
}));

export function loadReminderPrefs() {
  SecureStore.getItemAsync(PREFS_KEY).then(
    (raw) => {
      const saved = raw ? (JSON.parse(raw) as Partial<ReminderPrefs>) : {};
      useReminderPrefs.setState({ ...DEFAULT_REMINDER, ...saved, loaded: true });
    },
    (e) => {
      log.error('load reminder prefs failed', e);
      useReminderPrefs.setState({ loaded: true });
    },
  );
}
