// LLM provider adapters. Groq, OpenRouter and OpenAI share the OpenAI-compatible
// Chat Completions format. Anthropic and Gemini each have their own.
import type { ChatMessage } from './prompt';
import type { ProviderId, TokenUsage } from './types';

const OPENAI_ENDPOINTS: Partial<Record<ProviderId, string>> = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions',
};

/** transient → retry later; fatal → needs the user (bad key/model); invalid_json → model output unusable. */
export type LlmErrorKind = 'transient' | 'fatal' | 'invalid_json';

export class LlmCallError extends Error {
  constructor(
    public kind: LlmErrorKind,
    message: string,
    public rawText: string | null = null,
  ) {
    super(message);
  }
}

export interface ChatRequest {
  provider: ProviderId;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  /** Reply limit; the default fits a note with several entries. */
  maxTokens?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type ChatResult = { rawText: string; model: string; usage: TokenUsage | null };

export async function callChat(req: ChatRequest): Promise<ChatResult> {
  if (req.provider === 'anthropic') return callAnthropic(req);
  if (req.provider === 'gemini') return callGemini(req);
  return callOpenAICompat(req);
}

// ---------------------------------------------------------------------------
// OpenAI-compatible (Groq, OpenRouter, OpenAI)
// ---------------------------------------------------------------------------
async function callOpenAICompat(req: ChatRequest): Promise<ChatResult> {
  const {
    provider,
    apiKey,
    model,
    messages,
    maxTokens = 1000,
    timeoutMs = 10_000,
    fetchImpl = fetch,
  } = req;

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  };
  if (model.includes('gpt-oss')) {
    if (provider === 'groq') body.reasoning_effort = 'low';
    else body.reasoning = { effort: 'low', exclude: true };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') headers['X-Title'] = 'Voice Expense';

  const json = await doFetch(OPENAI_ENDPOINTS[provider]!, headers, body, timeoutMs, fetchImpl);

  const status = json._ok && json?.error ? Number(json.error.code) || 502 : json._status;
  if (status >= 200 && status < 300) {
    const content: unknown = json?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim())
      throw new LlmCallError('invalid_json', 'empty response');
    return { rawText: content, model: json?.model ?? model, usage: readUsage(json?.usage) };
  }

  return handleError(json, status, provider);
}

// ---------------------------------------------------------------------------
// Anthropic Messages API
// ---------------------------------------------------------------------------
async function callAnthropic(req: ChatRequest): Promise<ChatResult> {
  const { apiKey, model, messages, maxTokens = 1000, timeoutMs = 10_000, fetchImpl = fetch } = req;

  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');
  const userMessages = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role, content: m.content }));

  const body = {
    model,
    max_tokens: maxTokens,
    system,
    messages: userMessages,
    temperature: 0,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };

  const json = await doFetch(
    'https://api.anthropic.com/v1/messages',
    headers,
    body,
    timeoutMs,
    fetchImpl,
  );

  if (json._status >= 200 && json._status < 300) {
    const block = json?.content?.find((b: any) => b.type === 'text');
    const content = block?.text;
    if (typeof content !== 'string' || !content.trim())
      throw new LlmCallError('invalid_json', 'empty response');
    const usage: TokenUsage | null =
      json?.usage?.input_tokens != null
        ? { promptTokens: json.usage.input_tokens, completionTokens: json.usage.output_tokens ?? 0 }
        : null;
    return { rawText: content, model: json?.model ?? model, usage };
  }

  return handleError(json, json._status, 'anthropic');
}

// ---------------------------------------------------------------------------
// Google Gemini (generateContent)
// ---------------------------------------------------------------------------
async function callGemini(req: ChatRequest): Promise<ChatResult> {
  const { apiKey, model, messages, maxTokens = 1000, timeoutMs = 10_000, fetchImpl = fetch } = req;

  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: 0,
      maxOutputTokens: maxTokens,
      responseMimeType: 'application/json',
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  // Header, not ?key=: URLs end up in proxy and server logs.
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };

  const json = await doFetch(url, headers, body, timeoutMs, fetchImpl);

  if (json._status >= 200 && json._status < 300) {
    const content: unknown = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof content !== 'string' || !content.trim())
      throw new LlmCallError('invalid_json', 'empty response');
    const u = json?.usageMetadata;
    const usage: TokenUsage | null =
      u?.promptTokenCount != null
        ? { promptTokens: u.promptTokenCount, completionTokens: u.candidatesTokenCount ?? 0 }
        : null;
    return { rawText: content, model, usage };
  }

  return handleError(json, json._status, 'gemini');
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

async function doFetch(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  let text: string;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // Inside the timeout: a body that stalls after the headers would otherwise hang the queue.
    text = await res.text();
  } catch {
    throw new LlmCallError('transient', controller.signal.aborted ? 'timeout' : 'no internet');
  } finally {
    clearTimeout(timer);
  }

  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text };
  }
  json._status = res.status;
  json._ok = res.ok;
  return json;
}

function handleError(json: any, status: number, provider: string): never {
  const detail = String(json?.error?.message ?? json?._raw ?? '').slice(0, 160);
  if (
    status === 400 &&
    (json?.error?.code === 'json_validate_failed' || detail.includes('json_validate_failed'))
  ) {
    throw new LlmCallError('invalid_json', 'invalid JSON', json?.error?.failed_generation ?? null);
  }
  if (status === 401 || status === 403)
    throw new LlmCallError('fatal', `invalid API key (HTTP ${status})`);
  if (status === 429 || status === 408 || status >= 500)
    throw new LlmCallError('transient', `HTTP ${status}`);
  throw new LlmCallError('fatal', `${provider} HTTP ${status}: ${detail}`);
}

function readUsage(u: unknown): TokenUsage | null {
  const { prompt_tokens: p, completion_tokens: c } = (u ?? {}) as Record<string, unknown>;
  return typeof p === 'number' && typeof c === 'number'
    ? { promptTokens: p, completionTokens: c }
    : null;
}
