import { beforeAll, describe, expect, it, vi } from "vitest";

// Issue #85, review 1: without browser storage nothing stored can be missed, so Google Drive still syncs the data in
// memory; only a failed read stops it. Module state is per file, so this case, with no IndexedDB, has its own file.

const env = vi.hoisted(() => {
  // No `indexedDB` global: the stores get no IndexedDB store.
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
      dirty: true,
      backupDay: "9999-12-31",
      gamesBackupDay: "9999-12-31",
    }),
  );
  return { folders, uploads: [] as string[] };
});

vi.mock("../lib/storage/drive", () => ({
  DriveAuthError: class extends Error {},
  account: async () => null,
  clearToken: () => {},
  createFile: async (name: string) => ({ id: name, version: "2" }),
  updateFile: async (id: string) => {
    env.uploads.push(id);
    return { id, version: "2" };
  },
  deleteFile: async () => {},
  download: async () => "{}",
  ensureLayout: async () => env.folders,
  fileMeta: async (id: string) => ({ id, version: "1" }),
  findCoursesFile: async () => null,
  findGamesFile: async () => null,
  findSyncFile: async () => null,
  googleClientId: () => "client",
  listBackups: async () => [],
  listGameBackups: async () => [],
  listInbox: async () => [],
  moveFile: async () => {},
  preloadGoogle: () => {},
  requestToken: async () => {},
  revokeToken: async () => {},
  validToken: () => true,
}));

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
const { loadGames } = await import("../lib/games/gamesStore");
const { syncNow } = await import("../lib/storage/sync");

describe("syncing without browser storage", () => {
  beforeAll(async () => {
    await loadData();
    await loadGames();
  });

  it("uploads the app data changed in memory", async () => {
    const { data } = useApp.getState();
    useApp.setState({
      data: {
        ...data,
        profiles: [{ id: "p1" } as (typeof data.profiles)[number]],
      },
    });

    await syncNow();

    expect(env.uploads).toEqual(["data-file"]);
  });
});
