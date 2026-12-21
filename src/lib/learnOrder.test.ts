import { describe, expect, it, vi } from "vitest";
import { keyAfter, line } from "../test/lines";
import { keyToFen } from "./chess";
import { learnBatch } from "./learnOrder";
import { type ExplorerResult, explorerCacheKey } from "./lichess";
import { loadShareOf } from "./lineShares";
import type { ShareOf } from "./practiceLines";
import {
  addLine,
  newRepertoire,
  type Repertoire,
  setPaused,
} from "./repertoire";
import { gradeCard, Rating, syncCards } from "./srs";

// The device's Lichess cache, as `peekCache` sees it; counts that arrive go straight into it.
const device = vi.hoisted(() => ({ memory: new Map<string, unknown>() }));
vi.mock("./lichess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lichess")>()),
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
    expect(name(learnBatch(r, share, { wholeLines: false }))).toEqual([
      " | e4",
      "e4 c5 | Nf3",
      "e4 e5 | Nf3",
    ]);
  });

  it("reach-order.2: keeps tree order where positions are reached equally often", () => {
    const share = shares([[["e4"], { c5: 0.2, e5: 0.4, c6: 0.4 }]]);
    expect(name(learnBatch(r, share, { wholeLines: false, size: 4 }))).toEqual([
      " | e4",
      "e4 e5 | Nf3",
      "e4 c6 | d4",
      "e4 c5 | Nf3",
    ]);
  });

  it("reach-order.2: keeps tree order when nothing is known about the replies", () => {
    expect(name(learnBatch(r, () => undefined, { wholeLines: false }))).toEqual(
      [" | e4", "e4 e5 | Nf3", "e4 c5 | Nf3"],
    );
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
    expect(tName(learnBatch(t, share, { wholeLines: false, size: 7 }))).toEqual(
      [
        " | e4",
        " | Nf3",
        " | d4",
        "Nf3 Nc6 | e4",
        "e4 e5 | Nf3",
        "e4 e5 Nf3 Nc6 | Bc4",
        "d4 d5 | c4",
      ],
    );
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
    expect(
      tName(learnBatch(t, () => undefined, { wholeLines: false, size: 5 })),
    ).toEqual([
      " | Nh3",
      "Nh3 Nh6 | Ng5",
      "Nh3 Nh6 Ng5 Ng4 | Nf3",
      " | Nf3",
      "Nf3 Nf6 | e4",
    ]);
  });

  const share = shares([[["e4"], { c5: 0.5, e5: 0.3, c6: 0.2 }]]);

  it("reach-order: teaches only the new moves within the training depth", () => {
    expect(
      name(learnBatch({ ...r, trainDepth: 1 }, share, { wholeLines: false })),
    ).toEqual([" | e4"]);
  });

  it("reach-order: teaches nothing from a paused repertoire", () => {
    expect(
      learnBatch(setPaused(r, true), share, { wholeLines: false }),
    ).toEqual([]);
  });

  it("reach-order: the next batch goes on with the moves not yet learned", () => {
    const graded = learn(r, learnBatch(r, share, { wholeLines: false }));
    expect(name(learnBatch(graded, share, { wholeLines: false }))).toEqual([
      "e4 c6 | d4",
    ]);
  });
});

describe("line-batches: with whole lines on, batches follow one line", {
  tags: ["acceptance"],
}, () => {
  // 5 white moves in each line; 1.e4 c5 is the most often met, though it comes second in the tree.
  const italian = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4"];
  const sicilian = [
    "e4",
    "c5",
    "Nf3",
    "d6",
    "d4",
    "cxd4",
    "Nxd4",
    "Nf6",
    "Nc3",
  ];
  const r = rep("white", italian, sicilian);
  const share = shares([[["e4"], { e5: 0.4, c5: 0.6 }]]);
  const name = named(
    [italian, sicilian].flatMap((l) =>
      l.map((_, i) => l.slice(0, i)).filter((_, i) => i % 2 === 0),
    ),
  );

  it("line-batches.full: the top line has 5 unlearned moves, the batch is its first 3", () => {
    expect(name(learnBatch(r, share, { wholeLines: true }))).toEqual([
      " | e4",
      "e4 c5 | Nf3",
      "e4 c5 Nf3 d6 | d4",
    ]);
  });
  it("line-batches.line-end: the top line has 2 unlearned moves left, the batch is those 2", () => {
    const left2 = learn(r, learnBatch(r, share, { wholeLines: true }));
    expect(name(learnBatch(left2, share, { wholeLines: true }))).toEqual([
      "e4 c5 Nf3 d6 d4 cxd4 | Nxd4",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 | Nc3",
    ]);
  });
  it("line-batches.next-line: the top line has none left, the batch is the first 3 of the next line", () => {
    const first = learn(r, learnBatch(r, share, { wholeLines: true }));
    const done = learn(first, learnBatch(first, share, { wholeLines: true }));
    expect(name(learnBatch(done, share, { wholeLines: true }))).toEqual([
      "e4 e5 | Nf3",
      "e4 e5 Nf3 Nc6 | Bc4",
      "e4 e5 Nf3 Nc6 Bc4 Bc5 | c3",
    ]);
  });
  it("line-batches.shared-move: a move two lines share is taught once", () => {
    // 1.Nf3 Nc6 2.e4 e5 transposes into 1.e4 e5 2.Nf3 Nc6 and goes on with its 3.Bc4: both lines hold Bc4.
    const t = rep(
      "white",
      ["e4", "e5", "Nf3", "Nc6", "Bc4"],
      ["Nf3", "Nc6", "e4", "e5"],
    );
    const tShare = shares([[["e4"], { e5: 0.5 }]]);
    const tName = named([
      [],
      ["e4", "e5"],
      ["e4", "e5", "Nf3", "Nc6"],
      ["Nf3", "Nc6"],
    ]);
    const first = learnBatch(t, tShare, { wholeLines: true });
    expect(tName(first)).toEqual([
      " | Nf3",
      "Nf3 Nc6 | e4",
      "e4 e5 Nf3 Nc6 | Bc4",
    ]);
    expect(
      tName(learnBatch(learn(t, first), tShare, { wholeLines: true })),
    ).toEqual([" | e4", "e4 e5 | Nf3"]);
  });
  it("line-batches.depth: training depth cuts a line, ending its batch", () => {
    expect(
      name(learnBatch({ ...r, trainDepth: 2 }, share, { wholeLines: true })),
    ).toEqual([" | e4", "e4 c5 | Nf3"]);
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

  describe("with whole lines off", () => {
    // Tree order: e4, Nf3 (vs e5), Nf3 (vs c5), d4 (vs c6); 1...c5 is the most often met reply.
    const r = rep(
      "white",
      ["e4", "e5", "Nf3"],
      ["e4", "c5", "Nf3"],
      ["e4", "c6", "d4"],
    );
    const share = shares([[["e4"], { c5: 0.5, e5: 0.3, c6: 0.2 }]]);
    const show = replays(named([[], ["e4", "e5"], ["e4", "c5"], ["e4", "c6"]]));
    const first = learnBatch(r, share, { wholeLines: false, size: 1 });

    it("replay-line.1: the first card of a session replays its line", () => {
      const [card] = learnBatch(learn(r, first), share, { wholeLines: false });
      expect(show([card])).toEqual(["e4 c5 | Nf3: line"]);
    });
    it("replay-line.2: a card whose path goes through where the card before it led replays only the last move", () => {
      // The batch is e4, then Nf3 after 1.e4 c5, then Nf3 after 1.e4 e5.
      const [, card] = learnBatch(r, share, { wholeLines: false });
      expect(show([card])).toEqual(["e4 c5 | Nf3: last"]);
    });
    it("replay-line: a card that jumps to another line replays its line", () => {
      const [, , card] = learnBatch(r, share, { wholeLines: false });
      expect(show([card])).toEqual(["e4 e5 | Nf3: line"]);
    });
    it("replay-line.2: a batch's first card that continues from the last move of the batch before replays only the last move", () => {
      const [card] = learnBatch(learn(r, first), share, {
        wholeLines: false,
        after: first.at(-1),
      });
      expect(show([card])).toEqual(["e4 c5 | Nf3: last"]);
    });
    it("replay-line: a batch's first card that does not continue from the batch before replays its line", () => {
      // The first batch ends with Nf3 after 1.e4 e5; the next one starts with d4 after 1.e4 c6.
      const batch = learnBatch(r, share, { wholeLines: false });
      const [card] = learnBatch(learn(r, batch), share, {
        wholeLines: false,
        after: batch.at(-1),
      });
      expect(show([card])).toEqual(["e4 c6 | d4: line"]);
    });
  });
  describe("with whole lines on", () => {
    // 5 white moves in each line; 1.e4 c5 is the most often met.
    const italian = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4"];
    const sicilian = [
      "e4",
      "c5",
      "Nf3",
      "d6",
      "d4",
      "cxd4",
      "Nxd4",
      "Nf6",
      "Nc3",
    ];
    const r = rep("white", italian, sicilian);
    const share = shares([[["e4"], { e5: 0.4, c5: 0.6 }]]);
    const show = replays(
      named(
        [italian, sicilian].flatMap((l) =>
          l.map((_, i) => l.slice(0, i)).filter((_, i) => i % 2 === 0),
        ),
      ),
    );
    const first = learnBatch(r, share, { wholeLines: true });

    it("replay-line.1: the first batch replays its first card's line, then only the last moves", () => {
      expect(show(first)).toEqual([
        " | e4: line",
        "e4 c5 | Nf3: last",
        "e4 c5 Nf3 d6 | d4: last",
      ]);
    });
    it("replay-line.2: the next batch on the same line continues from the batch before", () => {
      const [card] = learnBatch(learn(r, first), share, {
        wholeLines: true,
        after: first.at(-1),
      });
      expect(show([card])).toEqual(["e4 c5 Nf3 d6 d4 cxd4 | Nxd4: last"]);
    });
    it("replay-line: the next batch on another line replays its line", () => {
      const second = learnBatch(learn(r, first), share, { wholeLines: true });
      const done = learn(learn(r, first), second);
      const [card] = learnBatch(done, share, {
        wholeLines: true,
        after: second.at(-1),
      });
      expect(show([card])).toEqual(["e4 e5 | Nf3: line"]);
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
    const before = name(learnBatch(r, shareOf, { wholeLines: false }));
    expect(before).toEqual([" | e4", "e4 e5 | Nf3", "e4 c5 | Nf3"]);

    device.memory.set(
      cacheKey,
      stats([
        ["e5", 10],
        ["c5", 90],
      ]),
    );
    expect(name(learnBatch(r, shareOf, { wholeLines: false }))).toEqual(before);
    // The next session loads the new counts.
    const next = await loadShareOf(r, { ratings: [], speeds: [] }, []);
    expect(name(learnBatch(r, next, { wholeLines: false }))).toEqual([
      " | e4",
      "e4 c5 | Nf3",
      "e4 e5 | Nf3",
    ]);
  });
});
