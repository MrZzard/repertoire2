import { beforeAll, describe, expect, it, vi } from "vitest";

// Issue #40, review 1: without browser storage (no IndexedDB, as in some private windows) a change lives only in
// memory, so the update banner's reload must keep refusing, however often it is pressed.
// Module state is per file, so this case, with no IndexedDB from the start, has its own file.

const env = vi.hoisted(() => {
  // No `indexedDB` global: the stores get no IndexedDB store. They still listen for the page hiding.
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

const { reloadForUpdate } = await import("../lib/device/version");
const { loadData, useApp } = await import("../lib/storage/store");
const { loadGames } = await import("../lib/games/gamesStore");

describe("reloadForUpdate without browser storage", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("#40-no-storage does not reload on a second press while a change is only in memory", async () => {
    useApp.setState({ data: { ...useApp.getState().data } });

    expect(await reloadForUpdate()).toBe(false);
    expect(await reloadForUpdate()).toBe(false);

    expect(env.reload).not.toHaveBeenCalled();
  });
});
