import type { Timestamp } from '@react-native-firebase/firestore';

import type { Direction, EntryType } from '@/features/llm/types';

/** The fields a user (or the LLM) can set. */
export interface EntryFields {
  type: EntryType;
  direction: Direction;
  amount: number | null;
  description: string | null;
  source: string | null;
  category: string | null;
  /** Loans only (IDEAS I9). Missing on entries written before 2026-11-21. */
  person?: string | null;
  spentAt: Timestamp;
}

/** users/{uid}/entries/{id} — see docs/DATA_MODEL.md */
export interface Entry extends EntryFields {
  id: string;
  commandId: string | null;
  /** The repeating entry it came from (settings/app → recurring). */
  recurringId?: string | null;
  /** The committee an instalment or payout belongs to (settings/app → committees). */
  committeeId?: string | null;
  currency: 'PKR';
  needsReview: boolean;
  reviewReason: string | null;
  confidence: number | null;
  edited: boolean;
  editedAt: Timestamp | null;
  original: EntryFields | null;
  deleted: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** A change to some fields of an entry. */
export type EntryPatch = Partial<
  EntryFields & Pick<Entry, 'needsReview' | 'reviewReason' | 'deleted' | 'committeeId'>
>;
