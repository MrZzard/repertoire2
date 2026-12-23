import { describe, expect, it } from "vitest";
import { defined } from "../../test/defined";
import { newProgress, type TacticsProgress } from "../skills/tactics/progress";
import { mergeData } from "./merge";
import { mergeEndgames, mergeTactics } from "./progressMerge";
import type { AppData } from "./store";

const phase = (ids: string[], runs: number, best: number, passed = false) => ({
  ids,
  runs,
  last: best,
  best,
  passed,
});

describe("training progress from two devices", () => {
  it("keeps what was done on each device", () => {
    const laptop: TacticsProgress = {
      ...newProgress(1500),
      rated: 30,
      rating: 1620,
      modules: {
        foundations: { learn: { pin: phase(["a", "b"], 2, 0.9, true) } },
      },
      courseRuns: { pin: { done: ["c:1", "c:2"], solved: 2, passes: 0 } },
      partial: {
        "learn:foundations:fork": {
          ids: ["x", "y", "z"],
          results: [{ id: "x", rating: 1, solved: true, ms: 1 }],
        },
      },
    };
    const phone: TacticsProgress = {
      ...newProgress(1500),
      rated: 5,
      rating: 1530,
      modules: { foundations: { learn: { trappedPiece: phase(["t"], 1, 1) } } },
      courseRuns: {
        pin: { done: ["c:3"], solved: 1, passes: 0 },
        fork: { done: ["c:9"], solved: 0, passes: 0 },
      },
      reviews: { q: { box: 1, due: 5 } },
    };
    const m = defined(mergeTactics(laptop, phone), "the merged tactics");
    expect(m.rating).toBe(1620);
    expect(Object.keys(m.modules.foundations.learn).sort()).toEqual([
      "pin",
      "trappedPiece",
    ]);
    expect(m.modules.foundations.learn.pin.passed).toBe(true);
    const courseRuns = defined(m.courseRuns, "the course runs");
    expect(courseRuns.pin.done.sort()).toEqual(["c:1", "c:2", "c:3"]);
    expect(courseRuns.fork.done).toEqual(["c:9"]);
    expect(
      defined(m.partial, "the partial lessons")["learn:foundations:fork"]
        .results,
    ).toHaveLength(1);
    expect(m.reviews.q.box).toBe(1);
  });

  it("a newer profile no longer wipes the other device’s progress", () => {
    const base = { id: "p1", name: "Fred" } as never;
    const mk = (tactics: TacticsProgress, updatedAt: number) =>
      ({
        version: 1,
        profiles: [{ ...(base as object), tactics, updatedAt }],
        repertoires: [],
        deleted: {},
      }) as unknown as AppData;
    const older = mk(
      {
        ...newProgress(1500),
        courseRuns: { pin: { done: ["a", "b", "c"], solved: 3, passes: 0 } },
      },
      1,
    );
    const newer = mk(
      {
        ...newProgress(1500),
        courseRuns: { trappedPiece: { done: ["t"], solved: 1, passes: 0 } },
      },
      2,
    );
    const merged = mergeData(newer, older);
    const tactics = defined(merged.profiles[0].tactics, "the merged tactics");
    expect(
      Object.keys(defined(tactics.courseRuns, "the course runs")).sort(),
    ).toEqual(["pin", "trappedPiece"]);
  });

  it("endgames: the record with more attempts", () => {
    const rec = (attempts: number) => ({
      box: attempts,
      due: 0,
      attempts,
      passes: 0,
      recent: [],
      best: 0,
      lastAt: attempts,
    });
    const m = defined(
      mergeEndgames(
        { drills: { a: rec(3) }, puzzles: {} },
        { drills: { a: rec(1), b: rec(2) }, puzzles: {} },
      ),
      "the merged endgames",
    );
    expect(m.drills.a.attempts).toBe(3);
    expect(m.drills.b.attempts).toBe(2);
  });
});
