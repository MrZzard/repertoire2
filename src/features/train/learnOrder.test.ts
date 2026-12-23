import { describe, expect, it, vi } from "vitest";
import { keyToFen } from "../../lib/chess/chess";
import {
  type ExplorerResult,
  explorerCacheKey,
} from "../../lib/lichess/lichess";
import { loadShareOf } from "../../lib/repertoire/lineShares";
import type { ShareOf } from "../../lib/repertoire/practiceLines";
import {
  addLine,
  newRepertoire,
  type Repertoire,
  setPaused,
} from "../../lib/repertoire/repertoire";
import { gradeCard, Rating, syncCards } from "../../lib/training/srs";
import { keyAfter, line } from "../../test/lines";
import { learnBatch, nextLine } from "./learnOrder";

// The device's Lichess cache, as `peekCache` sees it; counts that arrive go straight into it.
const device = vi.hoisted(() => ({ memory: new Map<string, unknown>() }));
vi.mock("../../lib/lichess/lichess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/lichess/lichess")>()),
  warmCache: async () => 0,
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

const rep = (side: "white" | "black", ...lines: string[][]) => {
  let r = newRepertoire("p", "R", side);
  for (const l of lines) r = addLine(r, line(l));
  return syncCards(r);
};
/** Each item as the moves before it and its own move, e.g. "e4 c5 | Nf3". */
const named = (positions: string[][]) => {
  const byKey = new Map(positions.map((m) => [keyAfter(m), m.join(" ")]));
  return (items: { from: string; san: string }[]) =>
    items.map((i) => `${byKey.get(i.from) ?? "?"} | ${i.san}`);
};
/** The repertoire once the given moves are learned. */
const learn = (r: Repertoire, items: { id: string }[]): Repertoire => ({
  ...r,
  cards: {
    ...r.cards,
    ...Object.fromEntries(
      items.map((i) => [i.id, gradeCard(r.cards[i.id], Rating.Good, 1000)]),
    ),
  },
});
/** Opponent shares by the moves that lead to their position. */
const shares = (table: [string[], Record<string, number>][]): ShareOf => {
  const at = new Map(table.map(([moves, s]) => [keyAfter(moves), s]));
  return (key, san) => {
    const s = at.get(key);
    return s ? (s[san] ?? 0) : undefined;
  };
};

describe("reach-order: new moves by how often their position is reached", {
  tags: ["acceptance"],
}, () => {
  // Tree order: e4, Nf3 (vs e5), Nf3 (vs c5), d4 (vs c6).
  const r = rep(
    "white",
    ["e4", "e5", "Nf3"],
    ["e4", "c5", "Nf3"],
    ["e4", "c6", "d4"],
  );
  const name = named([[], ["e4", "e5"], ["e4", "c5"], ["e4", "c6"]]);

  it("reach-order.1: teaches the move at the most often reached position first, 3 per batch", () => {
    const share = shares([[["e4"], { c5: 0.5, e5: 0.3, c6: 0.2 }]]);
    expect(name(learnBatch(r, share))).toEqual([
      " | e4",
      "e4 c5 | Nf3",
      "e4 e5 | Nf3",
    ]);
  });

  it("reach-order.2: keeps tree order where positions are reached equally often", () => {
    const share = shares([[["e4"], { c5: 0.2, e5: 0.4, c6: 0.4 }]]);
    expect(name(learnBatch(r, share, { size: 4 }))).toEqual([
      " | e4",
      "e4 e5 | Nf3",
      "e4 c6 | d4",
      "e4 c5 | Nf3",
    ]);
  });

  it("reach-order.2: keeps tree order when nothing is known about the replies", () => {
    expect(name(learnBatch(r, () => undefined))).toEqual([
      " | e4",
      "e4 e5 | Nf3",
      "e4 c5 | Nf3",
    ]);
  });

  it("reach-order: a transposed position is reached as often as its most often met move order", () => {
    // 1.e4 e5 2.Nf3 Nc6 is met 0.3 × 0.8 = 0.24 of the time, 1.Nf3 Nc6 2.e4 e5 0.5 × 0.6 = 0.3: Bc4 goes before c4 (0.25).
    const t = rep(
      "white",
      ["e4", "e5", "Nf3", "Nc6", "Bc4"],
      ["Nf3", "Nc6", "e4", "e5"],
      ["d4", "d5", "c4"],
    );
    const share = shares([
      [["e4"], { e5: 0.3 }],
      [["e4", "e5", "Nf3"], { Nc6: 0.8 }],
      [["Nf3"], { Nc6: 0.5 }],
      [["Nf3", "Nc6", "e4"], { e5: 0.6 }],
      [["d4"], { d5: 0.25 }],
    ]);
    const tName = named([
      [],
      ["e4", "e5"],
      ["e4", "e5", "Nf3", "Nc6"],
      ["Nf3", "Nc6"],
      ["d4", "d5"],
    ]);
    expect(tName(learnBatch(t, share, { size: 7 }))).toEqual([
      " | e4",
      " | Nf3",
      " | d4",
      "Nf3 Nc6 | e4",
      "e4 e5 | Nf3",
      "e4 e5 Nf3 Nc6 | Bc4",
      "d4 d5 | c4",
    ]);
  });

  it("reach-order.3: never teaches a move before the moves of its position's most often met move order", () => {
    // Every reply is the only one prepared and nothing is counted, so every position is reached equally often. The
    // position after 1.Nf3 Nf6 comes first in the tree by 1.Nh3 Nh6 2.Ng5 Ng4 3.Nf3 Nf6, but its shortest (most often
    // met) move order is 1.Nf3 Nf6, which comes later in the tree: 1.Nf3 is taught before 2.e4.
    const t = rep(
      "white",
      ["Nh3", "Nh6", "Ng5", "Ng4", "Nf3", "Nf6", "e4"],
      ["Nf3", "Nf6", "e4"],
    );
    const tName = named([
      [],
      ["Nh3", "Nh6"],
      ["Nh3", "Nh6", "Ng5", "Ng4"],
      ["Nf3", "Nf6"],
    ]);
    expect(tName(learnBatch(t, () => undefined, { size: 5 }))).toEqual([
      " | Nh3",
      "Nh3 Nh6 | Ng5",
      "Nh3 Nh6 Ng5 Ng4 | Nf3",
      " | Nf3",
      "Nf3 Nf6 | e4",
    ]);
  });

  const share = shares([[["e4"], { c5: 0.5, e5: 0.3, c6: 0.2 }]]);

  it("reach-order: teaches only the new moves within the training depth", () => {
    expect(name(learnBatch({ ...r, trainDepth: 1 }, share))).toEqual([" | e4"]);
  });

  it("reach-order: teaches nothing from a paused repertoire", () => {
    expect(learnBatch(setPaused(r, true), share)).toEqual([]);
  });

  it("reach-order: the next batch goes on with the moves not yet learned", () => {
    const graded = learn(r, learnBatch(r, share));
    expect(name(learnBatch(graded, share))).toEqual(["e4 c6 | d4"]);
  });
});

describe("whole-line: with whole lines on, a full line at a time", {
  tags: ["acceptance"],
}, () => {
  // 5 white moves in each line; 1.e4 c5 is the most often met, though it comes second in the tree.
  const italian = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4";
  const sicilian = "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3";
  const r = rep("white", italian.split(" "), sicilian.split(" "));
  const share = shares([[["e4"], { e5: 0.4, c5: 0.6 }]]);
  /** The moves of the line, and those it teaches. */
  const show = (l: ReturnType<typeof nextLine>) =>
    l && {
      line: l.moves.map((m) => m.san).join(" "),
      teaches: l.items.map((i) => i.san).join(" "),
    };
  const learnNext = (r: Repertoire, s = share) =>
    learn(r, nextLine(r, s)?.items ?? []);

  it("whole-line.full: the most played line, from the first move to its end, with all its new moves", () => {
    expect(show(nextLine(r, share))).toEqual({
      line: sicilian,
      teaches: "e4 Nf3 d4 Nxd4 Nc3",
    });
  });
  it("whole-line.next: then the next line, also from the first move, teaching what is still new in it", () => {
    expect(show(nextLine(learnNext(r), share))).toEqual({
      line: italian,
      teaches: "Nf3 Bc4 c3 d4",
    });
  });
  it("whole-line.none: no line once every move is learned", () => {
    expect(nextLine(learnNext(learnNext(r)), share)).toBeUndefined();
  });
  it("whole-line.all: line after line, every move is taught once, those reached by several move orders too", () => {
    let t = rep(
      "black",
      ...[
        "d4 Nf6 c4 e6 Nf3 b6",
        "c4 Nf6 d4 e6",
        "Nf3 Nf6 d4 e6 c4",
        "e4 c5 Nf3 d6",
        "Nf3 c5 e4",
      ].map((l) => l.split(" ")),
    );
    const all = Object.keys(t.cards).sort();
    const taught: string[] = [];
    for (
      let next = nextLine(t, () => undefined);
      next && taught.length <= all.length;
      next = nextLine(t, () => undefined)
    ) {
      taught.push(...next.items.map((i) => i.id));
      t = learn(t, next.items);
    }
    expect(taught.sort()).toEqual(all);
  });
  it("whole-line.depth: ends with your last move within the training depth", () => {
    expect(show(nextLine({ ...r, trainDepth: 2 }, share))).toEqual({
      line: "e4 c5 Nf3",
      teaches: "e4 Nf3",
    });
  });
  it("whole-line.your-move: ends with your move, without a reply you have no answer to", () => {
    const t = rep("white", ["e4", "e5", "Nf3", "Nc6"]);
    expect(show(nextLine(t, share))?.line).toBe("e4 e5 Nf3");
  });
  it("whole-line.shared-move: a move two lines share is taught once", () => {
    // 1.Nf3 Nc6 2.e4 e5 transposes into 1.e4 e5 2.Nf3 Nc6 and goes on with its 3.Bc4: both lines hold Bc4.
    const t = rep(
      "white",
      ["e4", "e5", "Nf3", "Nc6", "Bc4"],
      ["Nf3", "Nc6", "e4", "e5"],
    );
    const tShare = shares([[["e4"], { e5: 0.5 }]]);
    expect(show(nextLine(t, tShare))).toEqual({
      line: "e4 e5 Nf3 Nc6 Bc4",
      teaches: "e4 Nf3 Bc4",
    });
    expect(show(nextLine(learnNext(t, tShare), tShare))).toEqual({
      line: "Nf3 Nc6 e4 e5 Bc4",
      teaches: "Nf3 e4",
    });
  });
});

describe("replay-line: a new card shows where its line comes from", {
  tags: ["acceptance"],
}, () => {
  /** Each item as its move and how much of its line it replays, e.g. "e4 c5 | Nf3: line". */
  const replays =
    (name: (items: { from: string; san: string }[]) => string[]) =>
    (items: { from: string; san: string; replay: string }[]) =>
      name(items).map((n, i) => `${n}: ${items[i].replay}`);

  describe("card by card", () => {
    // Tree order: e4, Nf3 (vs e5), Nf3 (vs c5), d4 (vs c6); 1...c5 is the most often met reply.
    const r = rep(
      "white",
      ["e4", "e5", "Nf3"],
      ["e4", "c5", "Nf3"],
      ["e4", "c6", "d4"],
    );
    const share = shares([[["e4"], { c5: 0.5, e5: 0.3, c6: 0.2 }]]);
    const show = replays(named([[], ["e4", "e5"], ["e4", "c5"], ["e4", "c6"]]));
    const first = learnBatch(r, share, { size: 1 });

    it("replay-line.1: the first card of a session replays its line", () => {
      const [card] = learnBatch(learn(r, first), share);
      expect(show([card])).toEqual(["e4 c5 | Nf3: line"]);
    });
    it("replay-line.2: a card whose path goes through where the card before it led replays only the last move", () => {
      // The batch is e4, then Nf3 after 1.e4 c5, then Nf3 after 1.e4 e5.
      const [, card] = learnBatch(r, share);
      expect(show([card])).toEqual(["e4 c5 | Nf3: last"]);
    });
    it("replay-line: a card that jumps to another line replays its line", () => {
      const [, , card] = learnBatch(r, share);
      expect(show([card])).toEqual(["e4 e5 | Nf3: line"]);
    });
    it("replay-line.2: a batch's first card that continues from the last move of the batch before replays only the last move", () => {
      const [card] = learnBatch(learn(r, first), share, {
        after: first.at(-1),
      });
      expect(show([card])).toEqual(["e4 c5 | Nf3: last"]);
    });
    it("replay-line: a batch's first card that does not continue from the batch before replays its line", () => {
      // The first batch ends with Nf3 after 1.e4 e5; the next one starts with d4 after 1.e4 c6.
      const batch = learnBatch(r, share);
      const [card] = learnBatch(learn(r, batch), share, {
        after: batch.at(-1),
      });
      expect(show([card])).toEqual(["e4 c6 | d4: line"]);
    });
  });
});

describe("counts-frozen: counts that arrive during a session", {
  tags: ["acceptance"],
}, () => {
  it("counts-frozen: change nothing in the order of a session that holds one loaded ShareOf", async () => {
    const r = rep("white", ["e4", "e5", "Nf3"], ["e4", "c5", "Nf3"]);
    const name = named([[], ["e4", "e5"], ["e4", "c5"]]);
    const cacheKey = explorerCacheKey({
      db: "lichess",
      fen: keyToFen(keyAfter(["e4"])),
      ratings: [],
      speeds: [],
    });
    device.memory.set(
      cacheKey,
      stats([
        ["e5", 70],
        ["c5", 30],
      ]),
    );
    const shareOf = await loadShareOf(r, { ratings: [], speeds: [] }, []);
    const before = name(learnBatch(r, shareOf));
    expect(before).toEqual([" | e4", "e4 e5 | Nf3", "e4 c5 | Nf3"]);

    device.memory.set(
      cacheKey,
      stats([
        ["e5", 10],
        ["c5", 90],
      ]),
    );
    expect(name(learnBatch(r, shareOf))).toEqual(before);
    // The next session loads the new counts.
    const next = await loadShareOf(r, { ratings: [], speeds: [] }, []);
    expect(name(learnBatch(r, next))).toEqual([
      " | e4",
      "e4 c5 | Nf3",
      "e4 e5 | Nf3",
    ]);
  });
});
