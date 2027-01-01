import { askProviders, type ProviderConfig } from './ask';
import { buildMessages } from './prompt';
import { parseLlmResponse } from './schema';
import type { ExtractionContext, ExtractionResult } from './types';

/** Turns one note into entries. */
export async function extractEntries({
  ctx,
  providers,
  fetchImpl,
}: {
  ctx: ExtractionContext;
  providers: ProviderConfig[];
  fetchImpl?: typeof fetch;
}): Promise<ExtractionResult> {
  const { attempts, outcome } = await askProviders({
    messages: buildMessages(ctx),
    providers,
    parse: (raw) => {
      const r = parseLlmResponse(raw, {
        categories: ctx.categories,
        todayISODate: ctx.nowISO.slice(0, 10),
      });
      return r.ok ? { ok: true, value: { entries: r.entries, notes: r.notes } } : r;
    },
    fetchImpl,
  });
  return {
    attempts,
    outcome: outcome.kind === 'parsed' ? { kind: 'parsed', ...outcome.value } : outcome,
  };
}
