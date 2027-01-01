// Writes that have to wait because the phone is full. Memory only. Pure, tested in Node.

export type Space = 'ok' | 'low' | 'full';

const MB = 1024 * 1024;

/**
 * "full" starts before the last byte: Firestore can crash the app when the phone runs out while it
 * is writing, so nothing new is written from here on.
 */
export const spaceLevel = (freeBytes: number): Space =>
  freeBytes < 20 * MB ? 'full' : freeBytes < 200 * MB ? 'low' : 'ok';

/** `save` runs a write now, or keeps it until there is space again. The order never changes. */
export function createHolder<T>(isFull: () => boolean, run: (item: T) => void) {
  let held: T[] = [];
  const flush = (): number => {
    if (!held.length || isFull()) return 0;
    const ready = held;
    held = [];
    ready.forEach(run);
    return ready.length;
  };
  return {
    held: () => held,
    flush,
    /** false = it has to wait. */
    save(item: T): boolean {
      flush();
      if (isFull()) {
        held = [...held, item];
        return false;
      }
      run(item);
      return true;
    },
    drop() {
      held = [];
    },
  };
}
