// Persistence of the app data and of the games: each is read from IndexedDB once at startup, then every change is
// written shortly after it happens, and immediately when the tab is hidden or closed. One save indicator shows how
// all of them are doing.

import { get as idbGet, set as idbSet, type UseStore } from "idb-keyval";
import { create } from "zustand";

export type SaveStatus = "saved" | "saving" | "error";

export const useSaveState = create<{
  status: SaveStatus;
  at: number | null;
  error: string | null;
}>()(() => ({
  status: "saved",
  at: null,
  error: null,
}));

const STORAGE_UNAVAILABLE =
  "Browser storage is unavailable (private window or blocked site data). Changes are lost when you close this tab.";

/** What one loop tells the save indicator. */
interface LoopState {
  /** Why the latest change is not on disk; for a loop whose read failed, for good (until a reload). */
  error: string | null;
  /** A change waits to be written, and the indicator says "saving" meanwhile. */
  saving: boolean;
}

const loops = new Map<string, LoopState>();

function report(at?: number) {
  const states = [...loops.values()];
  const failed = states.find((s) => s.error);
  useSaveState.setState({
    status: failed
      ? "error"
      : states.some((s) => s.saving)
        ? "saving"
        : "saved",
    error: failed?.error ?? null,
    ...(at ? { at } : {}),
  });
}

export interface SaveLoop {
  /** Writes any pending change right now. Resolves `false` when a change is still not on disk (#40). */
  flush(): Promise<boolean>;
  /** Whether nothing stored was missed: the stored copy was read, found empty on a first visit, or there is no browser
   *  storage at all. After a failed read, nothing in memory may be written over the stored copy or synced elsewhere:
   *  it was built without what is stored (#85). */
  readonly read: boolean;
}

interface SaveLoopOptions<T> {
  /** The IndexedDB store; missing when the browser has none. */
  store: UseStore | undefined;
  key: string;
  /** How long after a change it is written, in ms. */
  delay: number;
  /** Whether a change waiting to be written shows as "saving" (the games change too often for it). */
  showSaving: boolean;
  /** Takes in what was stored (`undefined` when nothing was, or the read failed) and returns the value now in memory. */
  start(stored: T | undefined): T;
  current(): T;
  subscribe(listener: () => void): void;
}

/** Reads `key` from the store, then keeps it saved as the value changes. */
export async function startSaveLoop<T>(
  opts: SaveLoopOptions<T>,
): Promise<SaveLoop> {
  const { store, key } = opts;
  let read = true;
  let stored: T | undefined;
  if (store) {
    try {
      stored = (await idbGet(key, store)) as T | undefined;
    } catch (e) {
      read = false;
      console.error(`Reading ${key} failed`, e);
    }
  }
  const writable = read && !!store;
  const state: LoopState = {
    error: writable ? null : STORAGE_UNAVAILABLE,
    saving: false,
  };
  loops.set(key, state);
  let last = opts.start(stored);
  report();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let writing: Promise<void> | null = null;

  const write = async (): Promise<boolean> => {
    clearTimeout(timer);
    timer = undefined;
    // A write already under way may still fail: wait for it before reporting.
    while (writing) await writing;
    // A failed write leaves `dirty` set, so nothing pending means the last write reached disk. After a failed read
    // with nothing changed since, nothing is only in memory either (#40).
    if (!dirty) return true;
    // The change stays pending (`dirty`), so every later flush reports it too.
    if (!writable || !store) return false;
    dirty = false;
    const snapshot = last;
    // Report this write's own outcome: a change arriving meanwhile sets `dirty` again and has its own timer.
    let saved = true;
    writing = idbSet(key, snapshot, store)
      .then(() => {
        state.error = null;
        state.saving = opts.showSaving && dirty;
        report(Date.now());
      })
      .catch((e) => {
        saved = false;
        dirty = true; // try again with the next change or flush
        console.error(`Saving ${key} failed`, e);
        state.error = (e as Error)?.message || STORAGE_UNAVAILABLE;
        report();
      })
      .finally(() => {
        writing = null;
      });
    await writing;
    return saved;
  };

  opts.subscribe(() => {
    const value = opts.current();
    if (value === last) return;
    last = value;
    dirty = true;
    // A change that cannot be written leaves the error showing, never "saving".
    if (writable && opts.showSaving && !state.saving) {
      state.saving = true;
      report();
    }
    clearTimeout(timer);
    timer = setTimeout(() => void write(), opts.delay);
  });

  // pagehide and "hidden" are the reliable moments on phones and tablets; beforeunload often never fires there.
  addEventListener("pagehide", () => void write());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void write();
  });

  return { flush: write, read };
}
