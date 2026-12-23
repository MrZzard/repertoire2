// Merging a player's training progress from two devices piece by piece, so practice done on one device is never
// thrown away because the other device saved something later. Every rule keeps the side that got further.

import type { EndgameProgress } from "../skills/endgames/progress";
import type {
  CourseRun,
  CourseTestScore,
  CustomSet,
  ModuleState,
  PhaseState,
  TacticsProgress,
  WoodState,
} from "../skills/tactics/progress";

type Rec<T> = Record<string, T>;

function byKey<T>(
  a: Rec<T> | undefined,
  b: Rec<T> | undefined,
  pick: (x: T, y: T) => T,
): Rec<T> | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: Rec<T> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a ? pick(a[k], v) : v;
  return out;
}

const sameIds = (x: string[], y: string[]) =>
  x.length === y.length && x.every((id, i) => id === y[i]);

export function mergePhase(a: PhaseState, b: PhaseState): PhaseState {
  if (!sameIds(a.ids, b.ids)) {
    // Two different sets: the one passed, else the one played more.
    if (a.passed !== b.passed) return a.passed ? a : b;
    return b.runs > a.runs ? b : a;
  }
  const lead = b.runs > a.runs ? b : a;
  return {
    ...lead,
    runs: Math.max(a.runs, b.runs),
    best: Math.max(a.best, b.best),
    passed: a.passed || b.passed,
  };
}

const woodScore = (w: WoodState) => w.done.length * 1e6 + w.cycle * 1e4 + w.pos;
export const mergeWood = (a: WoodState, b: WoodState) =>
  woodScore(b) > woodScore(a) ? b : a;

function opt<T>(
  a: T | undefined,
  b: T | undefined,
  f: (x: T, y: T) => T,
): T | undefined {
  return a && b ? f(a, b) : (a ?? b);
}

export function mergeModule(a: ModuleState, b: ModuleState): ModuleState {
  // A device that already started a later round has the newer state of this module.
  if ((a.round ?? 1) !== (b.round ?? 1))
    return (a.round ?? 1) > (b.round ?? 1) ? a : b;
  return {
    ...b,
    ...a,
    learn: byKey(a.learn, b.learn, mergePhase) ?? {},
    mix: opt(a.mix, b.mix, mergePhase),
    combine: opt(a.combine, b.combine, mergePhase),
    wood: opt(a.wood, b.wood, mergeWood),
  };
}

function mergeCourseRun(a: CourseRun, b: CourseRun): CourseRun {
  if (a.passes !== b.passes) return a.passes > b.passes ? a : b;
  const done = [...new Set([...a.done, ...b.done])];
  return { done, solved: Math.max(a.solved, b.solved), passes: a.passes };
}

function mergeScore(a: CourseTestScore, b: CourseTestScore): CourseTestScore {
  const lead = b.runs > a.runs ? b : a;
  return {
    runs: Math.max(a.runs, b.runs),
    last: lead.last,
    best: Math.max(a.best, b.best),
  };
}

function mergeCustom(a: CustomSet[], b: CustomSet[]): CustomSet[] {
  const out = new Map(a.map((s) => [s.id, s]));
  for (const s of b) {
    const have = out.get(s.id);
    out.set(s.id, have ? { ...have, wood: mergeWood(have.wood, s.wood) } : s);
  }
  return [...out.values()];
}

const calcScore = (c: TacticsProgress["calc"]) =>
  c.mateRung * 1000 +
  c.ghostDepth * 1000 +
  Object.values(c.mate).reduce((n, r) => n + r.length, 0) +
  Object.values(c.ghost).reduce((n, r) => n + r.length, 0);

export function mergeTactics(
  a: TacticsProgress | undefined,
  b: TacticsProgress | undefined,
): TacticsProgress | undefined {
  if (!a || !b) return a ?? b;
  const rated = b.rated > a.rated ? b : a;
  type Partial = NonNullable<TacticsProgress["partial"]>[string];
  return {
    ...b,
    ...a,
    rating: rated.rating,
    rated: rated.rated,
    history: rated.history,
    modules: byKey(a.modules, b.modules, mergeModule) ?? {},
    // A review answered later has the later due date.
    reviews:
      byKey(a.reviews, b.reviews, (x, y) => (y.due > x.due ? y : x)) ?? {},
    custom: mergeCustom(a.custom, b.custom),
    calc: calcScore(b.calc) > calcScore(a.calc) ? b.calc : a.calc,
    partial: byKey<Partial>(a.partial, b.partial, (x, y) =>
      y.results.length > x.results.length ? y : x,
    ),
    courseRuns: byKey(a.courseRuns, b.courseRuns, mergeCourseRun),
    courseReviews: byKey(a.courseReviews, b.courseReviews, (x, y) =>
      y.due > x.due ? y : x,
    ),
    courseTests: byKey(a.courseTests, b.courseTests, mergeScore),
  };
}

export function mergeEndgames(
  a: EndgameProgress | undefined,
  b: EndgameProgress | undefined,
): EndgameProgress | undefined {
  if (!a || !b) return a ?? b;
  return {
    ...b,
    ...a,
    drills:
      byKey(a.drills, b.drills, (x, y) =>
        y.attempts > x.attempts ||
        (y.attempts === x.attempts && y.lastAt > x.lastAt)
          ? y
          : x,
      ) ?? {},
    puzzles:
      byKey(a.puzzles, b.puzzles, (x, y) =>
        y.total > x.total || (y.total === x.total && y.lastAt > x.lastAt)
          ? y
          : x,
      ) ?? {},
  };
}
