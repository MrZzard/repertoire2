import { beforeAll, describe, expect, it, vi } from "vitest";

const idbWrites = vi.hoisted(() => {
  // gamesStore keeps its IndexedDB store only when the browser has one, and listens for the page hiding.
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("document", {
    addEventListener: () => {},
    visibilityState: "visible",
    documentElement: {},
  });
  return [] as Array<() => void>;
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: () => new Promise<void>((resolve) => idbWrites.push(resolve)),
}));

const { flushGames, loadGames, useGames } = await import("./gamesStore");

describe("flushGames", () => {
  beforeAll(() => loadGames());

  it("R1-1: reports its write as saved though a newer games change arrived while it was being written", async () => {
    useGames.setState({ data: { ...useGames.getState().data, games: [] } });
    const flushed = flushGames();
    await vi.waitFor(() => expect(idbWrites).toHaveLength(1));

    useGames.setState({ data: { ...useGames.getState().data, games: [] } });
    idbWrites[0]();

    expect(await flushed).toBe(true);
  });
});
