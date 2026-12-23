import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Issue #40: the update banner's reload saves first, and keeps the tab open when that save failed, since a reload
// would lose the changes that only live in memory.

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
  return { reload, failing: new Set<string>() };
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async (key: string) => {
    if (env.failing.has(key)) throw new Error("QuotaExceededError");
  },
}));

const { reloadForUpdate } = await import("../lib/device/version");
const { flushLocal, loadData, useApp, useSaveState } = await import(
  "../lib/storage/store"
);
const { flushGames, loadGames, useGames } = await import(
  "../lib/games/gamesStore"
);
const { t } = await import("../lib/i18n/i18n");

const changeGames = () =>
  useGames.setState({ data: { ...useGames.getState().data, games: [] } });
const changeAppData = () =>
  useApp.setState({ data: { ...useApp.getState().data } });

describe("reloadForUpdate", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  beforeEach(async () => {
    // Start each case with everything on disk.
    env.failing.clear();
    await Promise.all([flushLocal(), flushGames()]);
    env.reload.mockClear();
    useApp.setState({ toast: null });
  });

  it("does not reload, and says saving failed, when the games could not be written", async () => {
    env.failing.add("games");
    changeGames();

    await reloadForUpdate();

    expect(env.reload).not.toHaveBeenCalled();
    expect(useApp.getState().toast?.message).toBe(t("save.noLocal"));
  });

  it("does not reload, and says saving failed, when the app data could not be written", async () => {
    env.failing.add("data");
    changeAppData();

    await reloadForUpdate();

    expect(env.reload).not.toHaveBeenCalled();
    expect(useSaveState.getState().status).toBe("error");
    expect(useApp.getState().toast?.message).toBe(t("save.noLocal"));
  });

  it("reloads once everything is saved", async () => {
    changeGames();
    changeAppData();

    await reloadForUpdate();

    expect(env.reload).toHaveBeenCalledOnce();
  });
});
