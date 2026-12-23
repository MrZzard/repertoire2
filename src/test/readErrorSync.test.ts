import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlayedGame } from "../lib/games/games";

// Issue #85: with Google Drive connected, data that could not be read at startup is neither uploaded nor merged, so
// the Drive copy keeps what this device failed to read.
// Module state is per file, so this startup case has its own file.

const env = vi.hoisted(() => {
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("document", {
    addEventListener: () => {},
    visibilityState: "visible",
    documentElement: {},
  });
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => items.set(k, v),
    removeItem: (k: string) => items.delete(k),
  });
  const folders = { root: "r", sync: "s", backups: "b" };
  // Connected, with both files unchanged on Drive since this device's last sync, changes waiting to go up, both
  // backups due, and a game waiting in the inbox.
  items.set(
    "repertoire2-drive-sync",
    JSON.stringify({
      connected: true,
      layout: 2,
      folders,
      fileId: "data-file",
      version: "1",
      gamesFileId: "games-file",
      gamesVersion: "1",
      dirty: true,
      gamesDirty: true,
      backupDay: "2000-01-01",
      gamesBackupDay: "2000-01-01",
    }),
  );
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
  return { folders, game, uploads: [] as string[] };
});

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async (key: string) => {
    if (key === "data" || key === "games") throw new Error("UnknownError");
    return undefined;
  },
  set: async () => {},
}));

vi.mock("../lib/storage/drive", () => {
  const upload = (id: string) => {
    env.uploads.push(id);
    return Promise.resolve({ id, version: "2" });
  };
  return {
    DriveAuthError: class extends Error {},
    account: async () => null,
    clearToken: () => {},
    createFile: (name: string) => upload(name),
    updateFile: (id: string) => upload(id),
    deleteFile: async (id: string) => {
      env.uploads.push(`delete ${id}`);
    },
    download: async (id: string) => {
      env.uploads.push(`download ${id}`);
      return "{}";
    },
    ensureLayout: async () => env.folders,
    fileMeta: async (id: string) => ({ id, version: "1" }),
    findCoursesFile: async () => null,
    findGamesFile: async () => null,
    findSyncFile: async () => null,
    googleClientId: () => "client",
    listBackups: async () => [],
    listGameBackups: async () => [],
    listInbox: async () => [{ id: "inbox-game", name: "game.json" }],
    moveFile: async () => {},
    preloadGoogle: () => {},
    requestToken: async () => {},
    revokeToken: async () => {},
    validToken: () => true,
  };
});

vi.mock("../lib/skills/courses/courses", () => ({
  applyRemoteCourses: async () => {},
  coursesFile: () => ({ courses: [], deleted: {} }),
  loadCourses: async () => {},
  mergeCourses: () => ({ courses: [], deleted: {} }),
  onLocalCourseChange: () => {},
  parseCoursesFile: () => ({ courses: [], deleted: {} }),
  sameCourses: () => true,
}));

const { loadData, useApp } = await import("../lib/storage/store");
const { loadGames, useGames } = await import("../lib/games/gamesStore");
const { syncNow, useSync } = await import("../lib/storage/sync");

describe("syncing after the stored data could not be read", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("neither uploads, merges, backs up nor takes in the inbox into the app data or the games", async () => {
    useApp.setState({
      data: { ...useApp.getState().data, activeProfileId: "p1" },
    });
    useGames.setState({
      data: { ...useGames.getState().data, games: [env.game as PlayedGame] },
    });

    await syncNow();

    expect(env.uploads).toEqual([]);
  });

  it("shows the sync as pending, not done, with no change waiting", async () => {
    const meta = JSON.parse(
      localStorage.getItem("repertoire2-drive-sync") ?? "{}",
    );
    localStorage.setItem(
      "repertoire2-drive-sync",
      JSON.stringify({ ...meta, dirty: false, gamesDirty: false }),
    );

    await syncNow();

    expect(useSync.getState().status).toBe("pending");
  });
});
