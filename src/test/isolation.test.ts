import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Regression guard: both apps are hosted on the SAME origin. Different URL paths
// do not isolate localStorage, IndexedDB or Drive appProperties.
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

describe("Repertoire 2 data isolation", () => {
  it("uses a distinct IndexedDB for repertoire, games and checks", () => {
    for (const path of [
      "../lib/storage/store.ts",
      "../lib/games/gamesStore.ts",
      "../lib/repertoire/checkResults.ts",
    ]) {
      expect(source(path)).toContain('createStore("repertoire2-data", "app")');
      expect(source(path)).not.toContain(
        'createStore("repertoire-data", "app")',
      );
    }
  });

  it("separates caches and model storage", () => {
    expect(source("../lib/lichess/lichess.ts")).toContain(
      'createStore("repertoire2-cache", "lichess")',
    );
    expect(source("../lib/engine/maia.ts")).toContain(
      'createStore("repertoire2-models", "models")',
    );
  });

  it("never discovers or updates legacy Drive files", () => {
    const drive = source("../lib/storage/drive.ts");
    expect(drive).toContain('const APP_KEY = "repertoire2App"');
    expect(drive).toContain('const FOLDER_NAME = "Repertoire 2 app"');
    expect(drive).toContain('const TOKEN_KEY = "repertoire2-google-token"');
    expect(source("../lib/storage/sync.ts")).toContain(
      'const META_KEY = "repertoire2-drive-sync"',
    );
  });

  it("does not share local session, game import or player preferences with v1", () => {
    const play = source("../features/play/PlayView.tsx");
    const games = source("../features/games/GamesView.tsx");
    const audit = source("../features/check/AuditView.tsx");
    const insights = source("../features/games/InsightsView.tsx");
    const imports = source("../features/games/ImportGamesDialog.tsx");
    expect(play).toContain('const CURRENT_KEY = "repertoire2-play-current"');
    expect(play).toContain('localStorage.getItem("repertoire2-play-prefs")');
    expect(games).toContain('localStorage.getItem("repertoire2-games-tab")');
    expect(audit).toContain('"repertoire2-gap-min-reach"');
    expect(audit).toContain('"repertoire2-gap-local"');
    expect(audit).toContain('"repertoire2-check-hide-done"');
    // The key in the source is a template literal per player: the text `${profileId}` itself.
    const perPlayer = (prefix: string) => `${prefix}-\${profileId}`;
    expect(insights).toContain(perPlayer("repertoire2-insights"));
    expect(imports).toContain(perPlayer("repertoire2-games-import"));
    expect(imports).toContain(perPlayer("repertoire2-lichess-fetched"));
    expect(source("../lib/repertoire/repScope.ts")).toContain(
      'const KEY = "repertoire2-rep-scope"',
    );
    expect(source("../lib/games/wakeLock.ts")).toContain(
      'const KEY = "repertoire2-analysis-keep-awake"',
    );
  });

  it("keeps the service-worker cache cleanup inside v2", () => {
    const sw = source("../../pwa/sw.js");
    expect(sw).toContain('const CACHE = "repertoire2-__BUILD__"');
    expect(sw).toContain('k.startsWith("repertoire2-")');
    expect(sw).not.toContain('k.startsWith("repertoire-")');
  });
});
