import { describe, expect, it, vi } from "vitest";
import { keyAfter, line } from "../../test/lines";
import { keyToFen } from "../chess/chess";
import type { PlayedGame } from "../games/games";
import { type ExplorerResult, explorerCacheKey } from "../lichess/lichess";
import { composeShareOf, lichessShare, loadShareOf } from "./lineShares";
import { replyCounts } from "./practiceReply";
import { addLine, newRepertoire } from "./repertoire";

// The device's cache: what IndexedDB holds, and what `warmCache` has loaded into memory for `peekCache`.
const device = vi.hoisted(() => ({
  stored: new Map<string, unknown>(),
  memory: new Map<string, unknown>(),
  warmed: [] as string[],
}));
vi.mock("../lichess/lichess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lichess/lichess")>()),
  warmCache: async (keys: string[]) => {
    device.warmed.push(...keys);
    for (const k of keys)
      if (device.stored.has(k)) device.memory.set(k, device.stored.get(k));
    return keys.length;
  },
  peekCache: (key: string) => device.memory.get(key),
}));

const stats = (moves: [string, number][]): ExplorerResult => ({
  white: moves.reduce((a, [, n]) => a + n, 0),
  draws: 0,
  black: 0,
  moves: moves.map(([san, n]) => ({
    san,
    uci: "",
    white: n,
    draws: 0,
    black: 0,
  })),
});
const game = (
  moves: string[],
  myColor: "white" | "black" = "white",
): PlayedGame =>
  ({
    id: moves.join(" "),
    profileId: "p",
    source: "pgn",
    white: "a",
    black: "b",
    myColor,
    result: "1-0",
    playedAt: 0,
    moves,
    addedAt: 0,
    updatedAt: 0,
  }) as PlayedGame;

const afterE4 = keyAfter(["e4"]);
// In your own games as White, 1.e4 was answered 1…c5 once and 1…e5 three times.
const own = replyCounts(
  [
    game(["e4", "c5"]),
    game(["e4", "e5"]),
    game(["e4", "e5"]),
    game(["e4", "e5"]),
  ],
  "white",
);
const peekFrom = (db: Map<string, ExplorerResult>) => (key: string) =>
  db.get(key);

describe("lichessShare", () => {
  it("LICHESS-1: a listed reply gets its games / the position's games, an unlisted one 0, and no counts or no games give undefined", () => {
    const counts = stats([
      ["c5", 30],
      ["e5", 70],
    ]);
    expect(lichessShare(counts, "e5")).toBeCloseTo(0.7);
    expect(lichessShare(counts, "d5")).toBe(0);
    expect(lichessShare(undefined, "e5")).toBeUndefined();
    expect(lichessShare(stats([]), "e5")).toBeUndefined();
  });
});

describe("composeShareOf", () => {
  it("SHARE-1: Lichess first: a reply the Lichess counts list gets its games / the position's games, whatever the own games say", {
    tags: ["acceptance"],
  }, () => {
    const shareOf = composeShareOf(
      peekFrom(
        new Map([
          [
            afterE4,
            stats([
              ["c5", 30],
              ["e5", 70],
            ]),
          ],
        ]),
      ),
      own,
    );
    expect(shareOf(afterE4, "e5")).toBeCloseTo(0.7);
  });
  it("SHARE-2: a position the Lichess counts list, without the reply, gives 0 even when own games play it", {
    tags: ["acceptance"],
  }, () => {
    const shareOf = composeShareOf(
      peekFrom(new Map([[afterE4, stats([["e5", 100]])]])),
      own,
    );
    expect(shareOf(afterE4, "c5")).toBe(0);
  });
  it("SHARE-3: with no Lichess counts for the position, a reply gets its games / the position's games in own games", {
    tags: ["acceptance"],
  }, () => {
    const shareOf = composeShareOf(peekFrom(new Map()), own);
    expect(shareOf(afterE4, "e5")).toBeCloseTo(0.75);
  });
  it("SHARE-4: a position neither the Lichess counts nor own games know gives undefined, for equal shares", {
    tags: ["acceptance"],
  }, () => {
    const shareOf = composeShareOf(
      peekFrom(new Map([[afterE4, stats([["e5", 100]])]])),
      own,
    );
    expect(shareOf(keyAfter(["d4"]), "d5")).toBeUndefined();
  });
});

describe("loadShareOf", () => {
  it("LOAD-1: warms every position where the opponent is to move, single-reply ones included, then shares come from the device's counts for the profile's filters and the own games of the repertoire's side", {
    tags: ["acceptance"],
  }, async () => {
    // White: 1.e4 c5 2.Nf3 d6 and 1.e4 e5 2.Nf3 Nc6. The opponent moves after 1.e4 (two replies) and after each 2.Nf3 (one).
    let rep = newRepertoire("p", "R", "white");
    for (const l of [
      ["e4", "c5", "Nf3", "d6"],
      ["e4", "e5", "Nf3", "Nc6"],
    ])
      rep = addLine(rep, line(l));
    const filters = { ratings: [2000, 1800], speeds: ["blitz"] };
    const cacheKey = (sans: string[]) =>
      explorerCacheKey({
        db: "lichess",
        fen: keyToFen(keyAfter(sans)),
        ...filters,
      });
    device.stored.set(
      cacheKey(["e4"]),
      stats([
        ["c5", 30],
        ["e5", 70],
      ]),
    );
    device.stored.set(
      cacheKey(["e4", "c5", "Nf3"]),
      stats([
        ["d6", 40],
        ["Nc6", 60],
      ]),
    );
    // The counts for other filters are not the profile's.
    device.stored.set(
      explorerCacheKey({
        db: "lichess",
        fen: keyToFen(keyAfter(["e4", "e5", "Nf3"])),
        ratings: [],
        speeds: [],
      }),
      stats([["Nc6", 1]]),
    );
    // Your games as White met 2…Nc6 and 2…Nf6 once each; your games as Black are not counted.
    const games = [
      game(["e4", "e5", "Nf3", "Nc6"]),
      game(["e4", "e5", "Nf3", "Nf6"]),
      game(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"], "black"),
    ];

    const shareOf = await loadShareOf(rep, filters, games);

    expect(new Set(device.warmed)).toEqual(
      new Set([
        cacheKey(["e4"]),
        cacheKey(["e4", "c5", "Nf3"]),
        cacheKey(["e4", "e5", "Nf3"]),
      ]),
    );
    expect(shareOf(keyAfter(["e4"]), "e5")).toBeCloseTo(0.7);
    expect(shareOf(keyAfter(["e4", "c5", "Nf3"]), "d6")).toBeCloseTo(0.4);
    expect(shareOf(keyAfter(["e4", "e5", "Nf3"]), "Nc6")).toBeCloseTo(0.5);
  });
});
