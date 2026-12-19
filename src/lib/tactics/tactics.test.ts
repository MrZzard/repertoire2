import { describe, expect, it } from "vitest";
import { MODULES, PHASES } from "./curriculum";
import {
  addMisses,
  advanceWood,
  applyRatings,
  climb,
  cycleOrder,
  dueReviews,
  finishedCycles,
  interleave,
  ladderPush,
  type ModuleState,
  moduleCollection,
  moduleStep,
  newProgress,
  newWood,
  nextModule,
  phaseResult,
  rate,
  reviewResult,
  woodMastered,
  woodTarget,
} from "./progress";

describe("rating", () => {
  it("moves up on a solve, down on a miss, more against a stronger puzzle", () => {
    expect(rate(1500, 0, 1500, true)).toBe(1520);
    expect(rate(1500, 0, 1500, false)).toBe(1480);
    expect(rate(1500, 100, 1900, true) - 1500).toBeGreaterThan(
      rate(1500, 100, 1500, true) - 1500,
    );
  });
  it("takes smaller steps once settled", () => {
    expect(rate(1500, 100, 1500, true)).toBe(1508);
  });
  it("keeps a history", () => {
    const p = applyRatings(newProgress(1750), [
      { rating: 1700, solved: true },
      { rating: 1800, solved: false },
    ]);
    expect(p.rated).toBe(2);
    expect(p.history.length).toBe(2);
    expect(p.history[1]).toBe(p.rating);
  });
});

describe("the path", () => {
  const mod = MODULES[0];
  const passed = (ids: string[]) => phaseResult(undefined, ids, 1, 0.5);

  it("starts with the first motif of the first module", () => {
    const p = newProgress(1500);
    expect(nextModule(p)?.id).toBe("foundations");
    expect(moduleStep(mod, undefined)).toEqual({
      phase: "learn",
      motif: mod.motifs[0],
    });
  });

  it("goes learn → mix → combine → woodpecker → done", () => {
    const st: ModuleState = { learn: {} };
    for (const m of mod.motifs) st.learn[m.theme] = passed([`${m.theme}-1`]);
    expect(moduleStep(mod, st).phase).toBe("mix");
    st.mix = passed(["mix-1"]);
    expect(moduleStep(mod, st).phase).toBe("combine");
    st.combine = passed(["c-1"]);
    expect(moduleStep(mod, st).phase).toBe("woodpecker");
    expect(moduleCollection(mod, st)).toHaveLength(mod.motifs.length + 2);
    st.wood = {
      ...newWood(),
      done: [1, 2, 3].map(() => ({ correct: 9, total: 10, ms: 1000 })),
    };
    expect(woodMastered(st.wood)).toBe(true);
    expect(moduleStep(mod, st).phase).toBe("done");
  });

  it("needs the pass mark: a failed run stays open", () => {
    const r = phaseResult(
      undefined,
      ["a"],
      5 / 8,
      PHASES.learn.pass / PHASES.learn.size,
    );
    expect(r.passed).toBe(false);
    const again = phaseResult(
      r,
      ["a"],
      7 / 8,
      PHASES.learn.pass / PHASES.learn.size,
    );
    expect(again).toMatchObject({ passed: true, runs: 2, best: 7 / 8 });
  });
});

describe("woodpecker", () => {
  it("closes a cycle and sets a faster target", () => {
    let w = newWood();
    w = advanceWood(w, 3, [
      { solved: true, ms: 10_000 },
      { solved: false, ms: 20_000 },
    ]);
    expect(w).toMatchObject({ cycle: 1, pos: 2, correct: 1 });
    w = advanceWood(w, 3, [{ solved: true, ms: 10_000 }]);
    expect(w.cycle).toBe(2);
    expect(w.pos).toBe(0);
    expect(w.done[0]).toEqual({ correct: 2, total: 3, ms: 40_000 });
    expect(woodTarget(w)).toBe(24_000);
  });
  it("STABLE-KEYS: numbers each finished cycle, the first 1", () => {
    let w = newWood();
    w = advanceWood(w, 1, [{ solved: true, ms: 5_000 }]);
    w = advanceWood(w, 1, [{ solved: false, ms: 3_000 }]);
    expect(finishedCycles(w)).toEqual([
      { n: 1, correct: 1, total: 1, ms: 5_000 },
      { n: 2, correct: 0, total: 1, ms: 3_000 },
    ]);
    expect(finishedCycles(undefined)).toEqual([]);
  });
  it("shuffles each cycle differently but keeps the same puzzles", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    const a = cycleOrder(ids, 1);
    const b = cycleOrder(ids, 2);
    expect([...a].sort()).toEqual([...ids].sort());
    expect(a).not.toEqual(b);
    expect(cycleOrder(ids, 1)).toEqual(a);
  });
  it("keeps the order a cycle had before, since saved progress counts places in it", () => {
    const ids = Array.from({ length: 8 }, (_, i) => `p${i}`);
    expect(cycleOrder(ids, 3)).toEqual([
      "p3",
      "p6",
      "p5",
      "p1",
      "p4",
      "p7",
      "p0",
      "p2",
    ]);
  });
});

describe("reviews", () => {
  const DAY = 86_400_000;
  it("brings a miss back after a night, then spaced out, then retires it", () => {
    let r = addMisses({}, ["x"], 0);
    expect(dueReviews({ ...newProgress(1500), reviews: r }, 1000)).toEqual([]);
    expect(dueReviews({ ...newProgress(1500), reviews: r }, DAY)).toEqual([
      "x",
    ]);
    r = reviewResult(r, "x", true, DAY);
    expect(r.x.box).toBe(1);
    r = reviewResult(r, "x", true, 2 * DAY);
    r = reviewResult(r, "x", true, 5 * DAY);
    r = reviewResult(r, "x", true, 12 * DAY);
    r = reviewResult(r, "x", true, 26 * DAY);
    expect(r.x).toBeUndefined();
  });
  it("starts over after a miss", () => {
    let r = addMisses({}, ["x"], 0);
    r = reviewResult(r, "x", true, DAY);
    r = reviewResult(r, "x", false, 2 * DAY);
    expect(r.x.box).toBe(0);
  });
});

describe("ladders and mixing", () => {
  it("climbs at 8 of the last 10", () => {
    let res: boolean[] = [];
    for (let i = 0; i < 7; i++) res = ladderPush(res, true);
    res = ladderPush(res, false);
    expect(climb(0, 0, res, 3)).toBe(0);
    res = ladderPush(res, true); // 9 played: not enough yet
    expect(climb(0, 0, res, 3)).toBe(0);
    res = ladderPush(res, false); // 8 of 10
    expect(climb(0, 0, res, 3)).toBe(1);
    expect(climb(1, 0, res, 3)).toBe(1);
  });
  it("interleaves without two neighbours from the same group where possible", () => {
    const out = interleave(
      [
        ["a1", "a2", "a3"],
        ["b1", "b2", "b3"],
        ["c1", "c2"],
      ],
      () => 0.3,
    );
    expect(out).toHaveLength(8);
    for (let i = 1; i < out.length; i++)
      expect(out[i][0]).not.toBe(out[i - 1][0]);
  });
});

describe("rounds and the woodpecker collection", () => {
  it("fills the collection up to its size, without positions of your courses", async () => {
    const {
      moduleCollection,
      woodNeed,
      startRound,
      usedIds,
      roundOf,
      newProgress,
    } = await import("./progress");
    const { MODULES, PHASES } = await import("./curriculum");
    const mod = MODULES[0];
    const st = {
      learn: {
        fork: {
          ids: ["a", "b", "c:x:1"],
          runs: 1,
          last: 1,
          best: 1,
          passed: true,
        },
      },
      mix: { ids: ["m"], runs: 1, last: 1, best: 1, passed: true },
    };
    expect(moduleCollection(mod, st)).toEqual(["a", "b", "m"]);
    expect(woodNeed(mod, st)).toBe(PHASES.woodpecker.size - 3);
    expect(
      woodNeed(mod, {
        ...st,
        woodExtra: Array.from({ length: 300 }, (_, i) => `w${i}`),
      }),
    ).toBe(0);
    const next = startRound(mod, st, 1850, 7);
    expect(roundOf(next)).toBe(2);
    expect(next.startRating).toBe(1850);
    expect(next.past).toEqual([
      { round: 1, start: 1850, end: 1850, ids: ["a", "b", "m"], at: 7 },
    ]);
    expect(
      usedIds({ ...newProgress(1500), modules: { [mod.id]: next } }).has("a"),
    ).toBe(true);
  });

  it("counts as used every puzzle of every phase, round and own set", async () => {
    const { usedIds, newProgress, newWood } = await import("./progress");
    const phase = (ids: string[]) => ({
      ids,
      runs: 1,
      last: 1,
      best: 1,
      passed: true,
    });
    const used = usedIds({
      ...newProgress(1500),
      modules: {
        a: {
          learn: { fork: phase(["l1", "l2"]), pin: phase(["l3"]) },
          mix: phase(["m"]),
          combine: phase(["c"]),
          woodExtra: ["w"],
          past: [
            { round: 1, start: 1, end: 1, ids: ["r1"], at: 0 },
            { round: 2, start: 1, end: 1, ids: ["r2"], at: 0 },
          ],
        },
        b: { learn: { skewer: phase(["l4"]) } },
      },
      custom: [
        {
          id: "s",
          name: "s",
          themes: [],
          rating: 1500,
          cycles: 1,
          ids: ["s1", "s2"],
          wood: newWood(),
          createdAt: 0,
        },
      ],
    });
    expect([...used].sort()).toEqual(
      ["c", "l1", "l2", "l3", "l4", "m", "r1", "r2", "s1", "s2", "w"].sort(),
    );
  });
});
