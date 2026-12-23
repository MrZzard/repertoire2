import { beforeAll, describe, expect, it, vi } from "vitest";

// Issue #85: when the stored games cannot be read at startup, the app must not write its empty list over them.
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
  vi.stubGlobal("location", { reload: vi.fn() });
  return { written: [] as string[] };
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async (key: string) => {
    if (key === "games") throw new Error("UnknownError");
    return undefined; // a first visit for the app data
  },
  set: async (key: string) => {
    env.written.push(key);
  },
}));

const { reloadForUpdate } = await import("../lib/device/version");
const { flushLocal, loadData, useApp, useSaveState } = await import(
  "../lib/storage/store"
);
const { flushGames, loadGames, useGames } = await import(
  "../lib/games/gamesStore"
);
const { saveNow } = await import("../lib/storage/sync");

describe("after the games could not be read", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("shows the error in the save indicator", () => {
    expect(useSaveState.getState().status).toBe("error");
  });

  it("still lets the update banner reload while nothing changed", async () => {
    expect(await flushGames()).toBe(true);
    expect(await reloadForUpdate()).toBe(true);
  });

  it("keeps a games change in memory and leaves the stored games as they are", async () => {
    useGames.setState({ data: { ...useGames.getState().data, games: [] } });

    expect(await flushGames()).toBe(false);
    expect(env.written).not.toContain("games");
  });

  it("still saves the app data, read without error, and keeps showing the games error", async () => {
    useApp.setState({ data: { ...useApp.getState().data } });

    expect(await flushLocal()).toBe(true);
    expect(env.written).toContain("data");
    expect(useSaveState.getState().status).toBe("error");
  });

  it("reports the app data as saved after training, though the indicator shows the games error", async () => {
    useApp.setState({ data: { ...useApp.getState().data } });

    expect((await saveNow()).local).toBe(true);
  });
});
