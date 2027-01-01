import { useEffect } from 'react';

import { syncScheduled } from '@/features/reminder/notifications';
import { useNow } from '@/lib/useNow';

import { planNotifications } from './plan';
import { useRepeats } from './useRepeats';

const KIND = { prefix: 'repeat-', channelId: 'repeats', channelName: 'Repeating entries' };

/** Keeps a notification scheduled for the next due days. Mount once while signed in. */
export function useRepeatRuntime(uid: string) {
  const now = useNow();
  const { repeats, paid } = useRepeats(uid, now);
  const planned = planNotifications(repeats, now, paid).map((n) => ({
    id: n.id,
    at: n.date.getTime(),
    // No amount: this can show on the lock screen.
    title: `${n.name.charAt(0).toUpperCase()}${n.name.slice(1)} is due today`,
  }));
  // Compared as text, so a settings update that changes nothing here reschedules nothing.
  const key = JSON.stringify(planned);

  useEffect(() => {
    void syncScheduled(
      KIND,
      (JSON.parse(key) as typeof planned).map(({ id, at, title }) => ({
        id,
        date: new Date(at),
        title,
        body: 'Open the chat to add it with one tap.',
      })),
    );
  }, [key]);

  // Signed out: the next account must not get these.
  useEffect(() => () => void syncScheduled(KIND, []), []);
}
