// What the buttons on a due repeating entry do.
import { createCommand } from '@/features/commands/repo';
import type { Preset } from '@/features/commands/types';
import { getSettingsSnapshot } from '@/features/settings/store';
import { formatPKR } from '@/lib/money';
import { showToast } from '@/lib/toast';

import type { Due } from './plan';

/**
 * Adds it as a normal message, without the AI. The id comes from the repeat and its day, so two
 * phones (or two taps) can't add the same one twice. Returns the message id.
 */
export function addDue(
  uid: string,
  { repeat, day }: Due,
  fields: Preset = repeat.fields,
  date = day,
): string {
  const { settings, saveItem } = getSettingsSnapshot();
  const id = createCommand(
    uid,
    `${fields.description ?? fields.type} · ${formatPKR(fields.amount)}`,
    { sttEngine: 'typed', locale: settings.sttLocale, recordingMode: 'typed' },
    { preset: { ...fields, date, recurringId: repeat.id } },
    `${repeat.id}_${day}`,
  );
  saveItem('recurring', { ...repeat, handledUntil: day });
  return id;
}

export function skipDue({ repeat, day }: Due) {
  const { saveItem } = getSettingsSnapshot();
  saveItem('recurring', { ...repeat, handledUntil: day });
  showToast({
    key: `skip-${repeat.id}-${day}`,
    title: `Skipped ${repeat.fields.description ?? 'this one'}`,
    action: { label: 'Undo', onPress: () => saveItem('recurring', repeat) },
  });
}
