// Decides what a note means. No Firebase or React Native imports, so it is tested in Node.
import type { ProviderConfig } from '@/features/llm/ask';
import { extractEntries } from '@/features/llm/extract';
import type { AttemptRecord } from '@/features/llm/types';
import { localISOWithOffset } from '@/lib/time';

import { planCommandResult, type CommandPlan } from './status';
import type { Command } from './types';

export interface ResolveContext {
  knownSources: string[];
  categories: string[];
  providers: ProviderConfig[];
  timeZone: string;
  fetchImpl?: typeof fetch;
}

/** The one place a note goes through: text in, everything to write back out. */
export async function resolveNote(
  cmd: Pick<Command, 'transcript' | 'createdAt' | 'attemptCount'>,
  { providers, fetchImpl, ...lists }: ResolveContext,
): Promise<{ attempts: AttemptRecord[]; plan: CommandPlan }> {
  const { attempts, outcome } = await extractEntries({
    ctx: {
      ...lists,
      transcript: cmd.transcript,
      // Relative dates ("yesterday") are relative to when it was said, not when it is processed.
      nowISO: localISOWithOffset(cmd.createdAt.toDate()),
    },
    providers,
    fetchImpl,
  });
  return { attempts, plan: planCommandResult(outcome, cmd.attemptCount, Date.now()) };
}
