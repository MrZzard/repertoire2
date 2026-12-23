import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "../lib/storage/store";

// Issue #85: when the app data (players and repertoires) cannot be read at startup, the app must not write its empty
// data over it, nor take its missing players as deleted and remove their games.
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
  const game = {
    id: "g1",
    profileId: "p1",
    source: "pgn",
    white: "a",
    black: "b",
    myColor: "white",
    result: "1-0",
    playedAt: 1,
    moves: [],
    addedAt: 1,
    updatedAt: 1,
  };
  return { written: [] as string[], game };
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async (key: string) => {
    if (key === "data") throw new Error("UnknownError");
    if (key === "games") return { version: 1, games: [env.game], deleted: {} };
    return undefined;
  },
  set: async (key: string) => {
    env.written.push(key);
  },
}));

// The stored game would start the engine: these cases are about saving, not analysis.
vi.mock("../lib/games/analyzer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/games/analyzer")>()),
  configureQueue: () => {},
  kickQueue: () => {},
}));

const { flushLocal, loadData, useApp } = await import("../lib/storage/store");
const { flushGames, loadGames, useGames } = await import(
  "../lib/games/gamesStore"
);

describe("after the app data could not be read", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("keeps a change in memory and leaves the stored app data as it is", async () => {
    useApp.setState({ data: { ...useApp.getState().data } });

    expect(await flushLocal()).toBe(false);
    expect(env.written).not.toContain("data");
  });

  it("does not delete the games of players it could not read when a player is created", async () => {
    const { data } = useApp.getState();
    useApp.setState({
      data: { ...data, profiles: [{ id: "p2" } as Profile] },
    });
    await flushGames();

    expect(useGames.getState().data.games.map((g) => g.id)).toEqual(["g1"]);
    expect(useGames.getState().data.deleted).toEqual({});
  });
});
