import { onSnapshot, type Query } from '@react-native-firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { log } from '@/lib/debugLog';

interface Snapshot<T> {
  key: string;
  data: T[];
  error: string | null;
}

/**
 * Realtime listener for a query. `makeQuery` is rebuilt only when `key` changes;
 * return null to stay idle (e.g. signed out). Loading = no snapshot yet for the current key.
 * `keepPrevious` keeps showing the old key's data until the new one arrives (e.g. loading more).
 */
export function useCollection<T>(key: string, makeQuery: () => Query | null, keepPrevious = false) {
  const [snap, setSnap] = useState<Snapshot<T> | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const q = makeQuery();
    if (!q) return;
    return onSnapshot(
      q,
      (s) =>
        setSnap({
          key,
          data: s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T),
          error: null,
        }),
      (e) => {
        // Most likely a missing composite index right after deploy, or rules.
        log.error(`listener ${key}`, e);
        setSnap({ key, data: [], error: friendlyLoadError(e) });
      },
    );
    // makeQuery is intentionally keyed by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshKey]);

  const current = keepPrevious || snap?.key === key ? snap : null;
  // A shared empty array keeps `data` referentially stable while loading (safe for memo deps).
  const data: T[] = current?.data ?? EMPTY;

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  return { data, loading: !current, error: current?.error ?? null, refresh };
}

const EMPTY: never[] = [];

/** What the user can do about a failed listener; the raw error is in the debug log. */
function friendlyLoadError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('permission-denied'))
    return 'Access to your data was refused. Sign out and sign in again.';
  if (code.includes('failed-precondition'))
    return 'The database needs an update (a missing index). Details are in the debug log.';
  return "Couldn't load your data. Check your connection, then reopen the app.";
}
