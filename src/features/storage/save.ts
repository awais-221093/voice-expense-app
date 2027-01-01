// Every Firestore write goes through `save`. Firestore writes to the phone first, and a full phone
// can crash the app there instead of reporting an error, so free space is checked before writing.
import { Paths } from 'expo-file-system';
import { Alert, AppState, Linking } from 'react-native';
import { create } from 'zustand';

import type { Command } from '@/features/commands/types';
import { log, logOnFail } from '@/lib/debugLog';
import { showToast } from '@/lib/toast';

import { createHolder, spaceLevel, type Space } from './holder';

interface Write {
  label: string;
  write: () => Promise<unknown>;
  /** A new note, so the chat can show it while it waits. */
  note?: Command;
}

const CHECK_MS = 30_000;

/** `notes` = new notes that are not saved yet, newest first. */
export const useStorage = create<{ level: Space; notes: Command[] }>()(() => ({
  level: 'ok',
  notes: [],
}));

function readLevel(): Space {
  let level: Space = 'ok';
  try {
    level = spaceLevel(Paths.availableDiskSpace);
  } catch {
    // Unknown is not full: saving must go on. Not logged: saving the log checks the space again.
  }
  if (level !== useStorage.getState().level) useStorage.setState({ level });
  return level;
}

export const isStorageFull = () => readLevel() === 'full';

const holder = createHolder<Write>(isStorageFull, ({ label, write }) => {
  write().catch(logOnFail(label));
});

const showHeld = () =>
  useStorage.setState({
    notes: holder
      .held()
      .flatMap((w) => w.note ?? [])
      .reverse(),
  });

/** Fire-and-forget, like every Firestore write here. Kept in memory while the phone is full. */
export function save(label: string, write: Write['write'], note?: Command) {
  const waiting = holder.held().length > 0;
  const saved = holder.save({ label, write, note });
  if (waiting || !saved) showHeld();
  if (!saved) warn('full');
}

let open = false;
/** The last level the user was told about, so each is said once until there is space again. */
let told: Space = 'ok';

function warn(level: 'low' | 'full') {
  told = level;
  if (open) return;
  open = true;
  const close = () => {
    open = false;
  };
  const [title, text] =
    level === 'full'
      ? [
          'Your phone storage is full',
          'New notes and changes can’t be saved. They are kept only while the app is open, and are lost when it closes.\n\nFree up space (photos, videos, unused apps), then come back: they save by themselves. Don’t clear Voice Expense’s own data.',
        ]
      : [
          'Your phone storage is almost full',
          'Free up some space soon. When it runs out, new notes can’t be saved and will be lost.',
        ];
  Alert.alert(
    title,
    text,
    [
      { text: 'Later', style: 'cancel', onPress: close },
      {
        text: 'Free up space',
        onPress: () => {
          close();
          Linking.sendIntent('android.settings.INTERNAL_STORAGE_SETTINGS').catch(() =>
            showToast({ key: `storage-${Date.now()}`, title: 'Open Settings → Storage' }),
          );
        },
      },
    ],
    { cancelable: true, onDismiss: close },
  );
}

/** Warns when space runs low and saves what was waiting once there is space. Returns a stop function. */
export function watchStorage(): () => void {
  const check = (remind: boolean) => {
    const level = readLevel();
    const saved = holder.flush();
    if (saved) {
      showHeld();
      log.info(`space again: ${saved} waiting writes saved`);
      showToast({
        key: `saved-${Date.now()}`,
        title: 'Everything is saved now',
        tone: 'success',
      });
    }
    if (level === 'ok') told = 'ok';
    // Going from full to low is good news, not a new warning.
    else if ((level === 'full' && told !== 'full') || (level === 'low' && told === 'ok'))
      warn(level);
    else if (remind && level === 'full' && holder.held().length) warn('full');
  };
  check(false);
  const timer = setInterval(() => check(false), CHECK_MS);
  const sub = AppState.addEventListener('change', (s) => s === 'active' && check(true));
  return () => {
    clearInterval(timer);
    sub.remove();
    // Signed out: these belong to the last account, and would be refused for the next one.
    holder.drop();
    showHeld();
  };
}
