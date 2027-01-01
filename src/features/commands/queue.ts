// Processing queue (plan §6.3). Derived from Firestore — there is no separate local queue to drift.
import { Timestamp } from '@react-native-firebase/firestore';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { activeCommittees } from '@/features/committees/plan';
import { findEntries, getEntry } from '@/features/entries/repo';
import type { ProviderConfig } from '@/features/llm/ask';
import { PROVIDER_IDS, type ProviderId } from '@/features/llm/types';
import { getSettingsSnapshot, useSettings } from '@/features/settings/store';
import { isStorageFull, useStorage } from '@/features/storage/save';
import { log } from '@/lib/debugLog';
import { isOnline, onNetworkChange } from '@/lib/network';
import { deviceTimeZone } from '@/lib/time';

import { commitProcessingResult, requeueCommand } from './repo';
import { isLocal, resolveLocally, resolveNote } from './resolve';
import type { Command } from './types';

/** Minimum gap between consecutive LLM calls to stay under provider rate limits. */
const INTER_CALL_MS = 1_500;
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Ids currently being sent to the LLM — lets the UI show "Understanding…". */
export const useInFlight = create<{ ids: string[] }>()(() => ({ ids: [] }));
const setInFlight = (id: string, on: boolean) =>
  useInFlight.setState((s) => ({ ids: on ? [...s.ids, id] : s.ids.filter((x) => x !== id) }));

async function processCommand(uid: string, cmd: Command) {
  const { settings, keys } = getSettingsSnapshot();
  const order: ProviderId[] = [settings.llmProvider];
  if (settings.fallbackEnabled) {
    for (const p of PROVIDER_IDS) if (p !== settings.llmProvider && keys[p]) order.push(p);
  }
  const providers: ProviderConfig[] = order
    .filter((id, i) => i === 0 || keys[id])
    .map((id) => ({ id, apiKey: keys[id], model: settings.llmModels[id] }));

  const { attempts, plan } = await resolveNote(cmd, {
    knownSources: settings.knownSources,
    categories: settings.categories,
    timeZone: deviceTimeZone(),
    providers,
    monthlyBudget: settings.monthlyBudget,
    categoryLimits: settings.categoryLimits,
    committees: activeCommittees(settings.committees),
    toTimestamp: (d) => Timestamp.fromDate(d),
    loadEntries: (what) => findEntries(uid, what),
    target: cmd.replyTo ? await getEntry(uid, cmd.replyTo) : null,
  });
  log.info(
    `command ${cmd.id} → ${plan.status}`,
    plan.statusReason ?? plan.reply?.kind ?? `${plan.entries.length} entries`,
  );
  // Per-attempt token counts for the debug screen (cost / prompt-size checks).
  for (const a of attempts) {
    const tokens = a.usage
      ? `${a.usage.promptTokens} in · ${a.usage.completionTokens} out`
      : 'no usage';
    log.info(`  attempt ${a.provider}/${a.model}: ${a.error ?? 'ok'} (${tokens})`);
  }
  commitProcessingResult(uid, cmd, attempts, plan);
}

/** Mount once while signed in. `open` = useOpenCommands().data */
export function useProcessingQueue(uid: string, open: Command[]) {
  const openRef = useRef(open);
  const running = useRef(false);
  /** A trigger arrived mid-run (e.g. a new command): run once more when this run ends. */
  const rerun = useRef(false);
  /** id → updatedAt we already processed, so a stale snapshot can't trigger a second run. */
  const handled = useRef(new Map<string, number>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runRef = useRef(async () => {});

  // Wake up when the earliest backoff expires.
  const scheduleNext = () => {
    if (timer.current) clearTimeout(timer.current);
    const next = openRef.current
      .filter((c) => c.status === 'pending' && c.nextRetryAt)
      .map((c) => c.nextRetryAt!.toMillis())
      .sort((a, b) => a - b)[0];
    if (next) timer.current = setTimeout(() => runRef.current(), Math.max(1000, next - Date.now()));
  };

  /** Messages the phone handles alone: at once, offline too, and never behind a slow AI call. */
  const runLocal = () =>
    openRef.current
      .filter((c) => c.status === 'pending' && c.entryIds.length === 0 && isLocal(c))
      .filter((c) => handled.current.get(c.id) !== c.updatedAt.toMillis())
      .forEach(async (cmd) => {
        handled.current.set(cmd.id, cmd.updatedAt.toMillis());
        try {
          const plan = resolveLocally(cmd, cmd.replyTo ? await getEntry(uid, cmd.replyTo) : null);
          if (plan) commitProcessingResult(uid, cmd, [], plan);
        } catch (e) {
          log.error(`local ${cmd.id}`, e);
          // Not on this phone and no internet: try again on the next trigger.
          handled.current.delete(cmd.id);
        }
      });

  const run = async () => {
    // The result couldn't be saved, so don't spend an AI call on it. Notes wait as "pending".
    if (isStorageFull()) return;
    runLocal();
    if (running.current) {
      rerun.current = true;
      return;
    }
    running.current = true;
    try {
      // Offline: don't call the LLM and don't burn attempts (DECISIONS #5).
      if (!(await isOnline())) return;
      const now = Date.now();
      const due = openRef.current
        .filter((c) => c.status === 'pending' && c.entryIds.length === 0 && !isLocal(c))
        .filter((c) => !c.nextRetryAt || c.nextRetryAt.toMillis() <= now)
        .filter((c) => handled.current.get(c.id) !== c.updatedAt.toMillis())
        .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
      for (let i = 0; i < due.length; i++) {
        const cmd = due[i];
        if (isStorageFull()) break;
        // Space out LLM calls to respect provider rate limits when many commands queue up.
        if (i > 0) await delay(INTER_CALL_MS);
        handled.current.set(cmd.id, cmd.updatedAt.toMillis());
        setInFlight(cmd.id, true);
        try {
          await processCommand(uid, cmd);
        } catch (e) {
          log.error(`process ${cmd.id}`, e);
        } finally {
          setInFlight(cmd.id, false);
        }
      }
    } finally {
      running.current = false;
      scheduleNext();
      if (rerun.current) {
        rerun.current = false;
        runRef.current();
      }
    }
  };

  // New or changed commands (including ones just spoken).
  // `run` only reads refs (and uid, fixed for this mount), so re-running on `open` is enough.
  useEffect(() => {
    runRef.current = run;
    openRef.current = open;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // App start is covered above; also reconnect and foreground.
  useEffect(() => {
    const unsubNet = onNetworkChange((online) => online && runRef.current());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && runRef.current());
    const unsubStorage = useStorage.subscribe(
      (s, before) => before.level === 'full' && s.level !== 'full' && runRef.current(),
    );
    return () => {
      unsubNet();
      sub.remove();
      unsubStorage();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // After a key/model change, re-run failed and entry-less needs_review commands once.
  const configVersion = useSettings((s) => s.llmConfigVersion);
  const mountedVersion = useRef(configVersion);
  useEffect(() => {
    if (configVersion === mountedVersion.current) return;
    openRef.current
      .filter((c) => c.status === 'failed' || c.status === 'needs_review')
      .forEach((c) => requeueCommand(uid, c.id));
  }, [configVersion, uid]);
}
