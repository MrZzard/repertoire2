import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlayedGame } from "../lib/games/games";

// Issue #85, review 2: when only the app data could not be read, Google Drive still syncs the games, read without
// error, and leaves the app data's file alone. Module state is per file, so this startup case has its own file.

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
    if (key === "data") throw new Error("UnknownError");
    if (key === "games") return { version: 1, games: [env.game], deleted: {} };
    return undefined;
  },
  set: async () => {},
}));

// The stored game would start the engine: this case is about syncing, not analysis.
vi.mock("../lib/games/analyzer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/games/analyzer")>()),
  configureQueue: () => {},
  kickQueue: () => {},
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
    deleteFile: async () => {},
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
const { syncNow } = await import("../lib/storage/sync");

describe("syncing after only the app data could not be read", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("uploads and backs up the games, and leaves the app data and the inbox alone", async () => {
    useApp.setState({
      data: { ...useApp.getState().data, activeProfileId: "p1" },
    });
    useGames.setState({
      data: {
        ...useGames.getState().data,
        games: [{ ...(env.game as PlayedGame), updatedAt: 2 }],
      },
    });

    await syncNow();

    // The games and their weekly backup go up; the app data, its daily backup and the inbox game wait.
    expect(env.uploads).toEqual([
      "games-file",
      expect.stringMatching(/^games-backup-/),
    ]);
    expect(
      JSON.parse(localStorage.getItem("repertoire2-drive-sync") ?? "{}").dirty,
    ).toBe(true);
  });
});
