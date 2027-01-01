// Shares entries as a CSV file through Android's share menu.
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { entriesToCsv } from './csv';
import type { Entry } from './types';

/** Sharing "ends" when an app is picked, and that app may still be reading the file. */
const KEEP_MS = 60_000;
const folder = new Directory(Paths.cache, 'export');
let timer: ReturnType<typeof setTimeout> | undefined;

function clear() {
  clearTimeout(timer);
  if (folder.exists) folder.delete();
}

export async function shareCsv(entries: Entry[], name: string) {
  // Also removes a file that was left behind when the app was closed too early.
  clear();
  folder.create();
  const file = new File(folder, `${name}.csv`);
  file.create();
  file.writeSync(entriesToCsv(entries));
  try {
    await shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export entries' });
  } finally {
    timer = setTimeout(clear, KEEP_MS);
  }
}
