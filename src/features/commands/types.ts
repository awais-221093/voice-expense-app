import type { Timestamp } from '@react-native-firebase/firestore';

import type { EntryFields, EntryPatch } from '@/features/entries/types';
import type { EntryFilter } from '@/features/llm/assistant';
import type { ProviderId, TokenUsage } from '@/features/llm/types';

export type CommandStatus = 'pending' | 'ok' | 'needs_review' | 'failed';

export interface LlmAttempt {
  at: Timestamp;
  provider: ProviderId;
  model: string;
  rawText: string | null;
  error: string | null;
  /** Missing on attempts written before 2026-11-21. */
  usage?: TokenUsage | null;
}

/** A ready-made entry, dated when the message is sent unless `date` ("YYYY-MM-DD") says otherwise. */
export type Preset = Omit<EntryFields, 'spentAt'> & {
  date?: string | null;
  recurringId?: string | null;
  committeeId?: string | null;
};

/** The message changed an entry. `before` and `after` hold the same fields, so it can be undone. */
export interface EditReply {
  kind: 'edit';
  entryId: string;
  before: EntryPatch;
  after: EntryPatch;
}

/** Several entries fit what should change: the user taps one. */
export interface ChooseReply {
  kind: 'choose';
  options: Pick<EditReply, 'entryId' | 'after'>[];
}

/** The answer to a question, as it was when asked. */
export interface AnswerReply {
  kind: 'answer';
  title: string;
  /** What was counted, e.g. "Spending · food · 1–12 January 2027". */
  detail: string;
  lines: string[];
  /** The entries behind it, for Activity; null when there is nothing to show. */
  filter: EntryFilter | null;
}

/** It looked like a question, but nobody could tell which one. */
export interface HelpReply {
  kind: 'help';
}

/** A reply that can't be worked out later from the entries. */
export type StoredReply = EditReply | ChooseReply | AnswerReply | HelpReply;

/** users/{uid}/commands/{id} — see docs/DATA_MODEL.md */
export interface Command {
  id: string;
  transcript: string;
  llmAttempts: LlmAttempt[];
  status: CommandStatus;
  statusReason: string | null;
  attemptCount: number;
  nextRetryAt: Timestamp | null;
  entryIds: string[];
  createdAt: Timestamp;
  syncedAt: Timestamp | null;
  updatedAt: Timestamp;
  dismissedAt: Timestamp | null;
  /** A one-tap note: saved as it is, without the AI. */
  preset?: Preset | null;
  /** The entry whose missing amount this message was sent to answer. */
  replyTo?: string | null;
  reply?: StoredReply | null;
  meta: {
    /** 'typed' = entered with the keyboard instead of speech (IDEAS I2). */
    sttEngine: 'on-device' | 'online' | 'typed';
    locale: string;
    recordingMode: 'hold' | 'tap' | 'typed';
    appVersion: string;
  };
}
