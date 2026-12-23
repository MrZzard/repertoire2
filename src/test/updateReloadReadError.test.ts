import { beforeAll, describe, expect, it, vi } from "vitest";

// Issue #40, review 1: the save indicator stays on "could not save" after the app data could not be read at startup,
// but with nothing changed since there is nothing only in memory, so the update banner's reload must still reload.
// Module state is per file, so this startup case has its own file.

const env = vi.hoisted(() => {
  // The stores keep their IndexedDB store only when the browser has one, and listen for the page hiding.
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("document", {
    addEventListener: () => {},
    visibilityState: "visible",
    documentElement: {},
  });
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  return { reload };
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async (key: string) => {
    if (key === "data") throw new Error("UnknownError");
    return undefined;
  },
  set: async () => {},
}));

const { reloadForUpdate } = await import("../lib/device/version");
const { loadData, useSaveState } = await import("../lib/storage/store");
const { loadGames } = await import("../lib/games/gamesStore");

describe("reloadForUpdate after a failed startup read", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("#40-startup-read reloads when nothing changed since the app data could not be read", async () => {
    expect(useSaveState.getState().status).toBe("error");

    expect(await reloadForUpdate()).toBe(true);

    expect(env.reload).toHaveBeenCalledOnce();
  });
});
