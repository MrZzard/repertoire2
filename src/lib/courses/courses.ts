// Your own courses: imported PGN files, kept on this device only (IndexedDB), never in the app's code or repository.
// Each chapter is linked to a place in the existing track; the links are guessed at import and can be changed.

import {
  createStore,
  del as idbDel,
  get as idbGet,
  keys as idbKeys,
  set as idbSet,
} from "idb-keyval";
import { useSyncExternalStore } from "react";
import {
  type CourseLesson,
  type CurriculumExtra,
  type Drill,
  type PuzzleTest,
  type Stage,
  setCurriculumExtra,
} from "../endgames/curriculum";
import type { Puzzle } from "../endgames/puzzles";
import { motifByTheme } from "../tactics/curriculum";
import { setLocalPuzzleSource, type TPuzzle } from "../tactics/lichess";
import {
  type CourseChapter,
  type CourseItem,
  PARSER_VERSION,
  parseCourse,
} from "./pgn";

export type CourseKind = "endgames" | "mates" | "tactics";

/** Where a chapter goes.
 *  - endgames: each position into the endgame section that fits its material.
 *  - endgame-test: a test stage at the end of the endgame path (positions mixed, nobody tells you the rule).
 *  - mate: into the mating-pattern test of that Lichess theme (your positions first, then Lichess).
 *  - mate-new: a new pattern test made of the chapter's own positions.
 *  - tactic / tactic-new: the tactics path (motif theme or a new motif, its own Learn and Mix).
 *  - tactic-test: a mixed test from your course, after the modules.
 *  - skip: left out. */
export type ChapterTarget =
  | { to: "endgames" }
  | { to: "endgame-test" }
  | { to: "mate"; theme: string }
  | { to: "mate-new" }
  | { to: "tactic"; theme: string }
  | { to: "tactic-new" }
  | { to: "tactic-test" }
  | { to: "skip" };

export interface MappedChapter extends CourseChapter {
  target: ChapterTarget;
}

export interface Course {
  id: string;
  name: string;
  importedAt: number;
  /** Last change (mapping, resolution): the newer copy wins when devices sync. */
  updatedAt?: number;
  kind: CourseKind;
  chapters: MappedChapter[];
  items: CourseItem[];
  skipped: number;
  /** The file itself, so a better reading in a later version of the app can read it again. */
  pgn?: string;
  fileName?: string;
  parser?: number;
  /** Side and goal of endgame positions, once the tablebase or engine has told (saved so it is asked once). */
  resolved?: Record<string, { side: "white" | "black"; goal: "win" | "draw" }>;
}

const idb =
  typeof indexedDB !== "undefined"
    ? createStore("repertoire2-courses", "courses")
    : undefined;
let cache: Course[] = [];

export const courses = () => cache;

let loaded: Promise<Course[]> | null = null;

export function loadCourses(): Promise<Course[]> {
  loaded ??= (async () => {
    if (!idb) return cache;
    const out: Course[] = [];
    for (const k of await idbKeys(idb).catch(() => [])) {
      const c = (await idbGet(k, idb).catch(() => undefined)) as
        | Course
        | undefined;
      if (c?.items) out.push(c);
    }
    cache = out.sort((a, b) => a.importedAt - b.importedAt);
    // Read again with the current reader when the file is kept (your mapping stays).
    for (const c of cache) {
      if ((c.parser ?? 1) >= PARSER_VERSION) continue;
      if (!c.pgn) {
        // Without the file the old reading stays, except this: a game from the first move is a page to read.
        const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w";
        cache = cache.map((x) =>
          x.id === c.id
            ? {
                ...x,
                items: x.items.map((i) =>
                  i.kind === "puzzle" && i.fen.startsWith(START)
                    ? { ...i, kind: "lesson" as const, moves: [] }
                    : i,
                ),
              }
            : x,
        );
        continue;
      }
      const again = reread(c, c.pgn);
      cache = cache.map((x) => (x.id === c.id ? again : x));
      if (idb) await idbSet(c.id, again, idb).catch(() => undefined);
    }
    applyCourses();
    return cache;
  })();
  return loaded;
}

export async function saveCourse(c: Course) {
  const next = { ...c, updatedAt: Date.now() };
  cache = [...cache.filter((x) => x.id !== c.id), next].sort(
    (a, b) => a.importedAt - b.importedAt,
  );
  applyCourses();
  localChanged();
  if (idb) await idbSet(c.id, next, idb);
}

export async function deleteCourse(id: string) {
  cache = cache.filter((c) => c.id !== id);
  writeDeleted({ ...readDeleted(), [id]: Date.now() });
  applyCourses();
  localChanged();
  if (idb) await idbDel(id, idb);
}

// ---- Sync (Google Drive, through sync.ts): one file with every course and the deletions ----

const DELETED_KEY = "repertoire2-courses-deleted";
function readDeleted(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function writeDeleted(d: Record<string, number>) {
  try {
    localStorage.setItem(DELETED_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

export interface CoursesFile {
  app: "repertoire2-courses";
  version: 1;
  courses: Course[];
  deleted: Record<string, number>;
}

const localListeners = new Set<() => void>();
function localChanged() {
  for (const f of localListeners) f();
}
/** Called when you import, change or delete a course on this device (not when a synced copy comes in). */
export function onLocalCourseChange(f: () => void) {
  localListeners.add(f);
  return () => localListeners.delete(f);
}

const stamp = (c: Course) => c.updatedAt ?? c.importedAt;

export function coursesFile(): CoursesFile {
  return {
    app: "repertoire2-courses",
    version: 1,
    courses: cache,
    deleted: readDeleted(),
  };
}

export function parseCoursesFile(text: string): CoursesFile {
  const f = JSON.parse(text) as Partial<CoursesFile>;
  return {
    app: "repertoire2-courses",
    version: 1,
    courses: Array.isArray(f.courses)
      ? f.courses.filter((c) => c?.id && c.items)
      : [],
    deleted: f.deleted ?? {},
  };
}

/** Both sides together: the newer copy of each course, deletions win over older copies. */
export function mergeCourses(a: CoursesFile, b: CoursesFile): CoursesFile {
  const deleted: Record<string, number> = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted))
    deleted[id] = Math.max(deleted[id] ?? 0, t);
  const byId = new Map<string, Course>();
  for (const c of [...a.courses, ...b.courses]) {
    const have = byId.get(c.id);
    if (!have) byId.set(c.id, c);
    else {
      const [newer, older] = stamp(c) > stamp(have) ? [c, have] : [have, c];
      byId.set(c.id, {
        ...newer,
        resolved: { ...older.resolved, ...newer.resolved },
      });
    }
  }
  const courses = [...byId.values()]
    .filter((c) => !(deleted[c.id] && deleted[c.id] >= stamp(c)))
    .sort((x, y) => x.importedAt - y.importedAt);
  return { app: "repertoire2-courses", version: 1, courses, deleted };
}

export function sameCourses(a: CoursesFile, b: CoursesFile): boolean {
  const key = (f: CoursesFile) =>
    JSON.stringify([
      f.courses.map((c) => [
        c.id,
        stamp(c),
        Object.keys(c.resolved ?? {}).length,
      ]),
      Object.keys(f.deleted).sort(),
    ]);
  return key(a) === key(b);
}

/** Takes in what came from Drive (already merged with this device's courses). */
export async function applyRemoteCourses(f: CoursesFile) {
  const before = new Map(cache.map((c) => [c.id, c]));
  cache = f.courses;
  writeDeleted(f.deleted);
  applyCourses();
  if (!idb) return;
  for (const c of cache) if (before.get(c.id) !== c) await idbSet(c.id, c, idb);
  for (const id of before.keys())
    if (!cache.some((c) => c.id === id)) await idbDel(id, idb);
}

// ---- Import ----

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/\.pgn$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "course";

export function courseName(fileName: string) {
  return fileName
    .replace(/\.pgn$/i, "")
    .replace(/^[0-9a-f]{8}-/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function guessKind(
  items: CourseItem[],
  chapters: CourseChapter[],
): CourseKind {
  const puzzles = items.filter((i) => i.kind === "puzzle");
  const small = puzzles.filter((i) => i.pieces <= 7).length;
  const mateChapters = chapters.filter((c) => /\bmate\b/i.test(c.title)).length;
  if (chapters.length && mateChapters >= chapters.length * 0.6) return "mates";
  if (puzzles.length && small >= puzzles.length * 0.6) return "endgames";
  return "tactics";
}

/** Named mates → Lichess themes with a test in the endgame screen. */
const MATE_THEMES: [RegExp, string][] = [
  [/epa(ul|lu)et/i, "epauletteMate"],
  [/swallow/i, "swallowstailMate"],
  [/cozio|dovetail/i, "dovetailMate"],
  [/kill\s*box/i, "killBoxMate"],
  [/triangle/i, "triangleMate"],
  [/balestra/i, "balestraMate"],
  [/back[\s-]*rank/i, "backRankMate"],
  [/blind\s*swine/i, "blindSwineMate"],
  [/opera/i, "operaMate"],
  [/pillsbury/i, "pillsburysMate"],
  [/morphy/i, "morphysMate"],
  [/corner/i, "cornerMate"],
  [/anastasia/i, "anastasiaMate"],
  [/arabian/i, "arabianMate"],
  [/vukovi/i, "vukovicMate"],
  [/hook/i, "hookMate"],
  [/bod[eo]n/i, "bodenMate"],
  [/smother/i, "smotheredMate"],
  [/double\s*bishop/i, "doubleBishopMate"],
];

export function guessMateTheme(title: string): string | null {
  return MATE_THEMES.find(([re]) => re.test(title))?.[1] ?? null;
}

/** Tactics chapters → Lichess motif themes (used by the tactics path). null: a mixed test. */
const TACTIC_THEMES: [RegExp, string | null][] = [
  [/mixed|notice|key questions/i, null],
  [/counter/i, "defensiveMove"],
  [/skewer/i, "skewer"],
  [/x-?ray/i, "xRayAttack"],
  [/\bpin/i, "pin"],
  [/fork|double attack/i, "fork"],
  [/annihilat/i, "capturingDefender"],
  [/destroy/i, "exposedKing"],
  [/deflect|distract|overload/i, "deflection"],
  [/double check/i, "doubleCheck"],
  [/discovered check/i, "discoveredCheck"],
  [/discovered/i, "discoveredAttack"],
  [/decoy|attraction/i, "attraction"],
  [/intermediate|zwischen|intermezzo|in-between/i, "intermezzo"],
  [/interfer/i, "interference"],
  [/clearance/i, "clearance"],
  [/promotion/i, "advancedPawn"],
  [/sacrific|bomb/i, "sacrifice"],
  [/hanging|loose/i, "hangingPiece"],
  [/trapped/i, "trappedPiece"],
  [/quiet/i, "quietMove"],
];

export function guessTarget(
  kind: CourseKind,
  chapter: CourseChapter,
  items: CourseItem[],
): ChapterTarget {
  const mine = items.filter((i) => i.chapter === chapter.index);
  const puzzles = mine.filter((i) => i.kind === "puzzle");
  if (kind === "endgames") {
    if (!mine.length) return { to: "skip" };
    if (/test/i.test(chapter.title)) return { to: "endgame-test" };
    return { to: "endgames" };
  }
  if (!puzzles.length) return { to: "skip" };
  if (kind === "mates") {
    const theme = guessMateTheme(chapter.title);
    return theme ? { to: "mate", theme } : { to: "mate-new" };
  }
  const hit = TACTIC_THEMES.find(([re]) => re.test(chapter.title));
  if (hit)
    return hit[1] ? { to: "tactic", theme: hit[1] } : { to: "tactic-test" };
  return { to: "tactic-new" };
}

/** Imports a file. The same course imported again replaces the old copy and keeps your mapping and scores. */
export function importCourse(
  fileName: string,
  pgn: string,
  now = Date.now(),
): Course {
  const id = `c-${slug(courseName(fileName))}`;
  const old = cache.find((c) => c.id === id);
  if (old) return reread({ ...old, fileName }, pgn);
  const parsed = parseCourse(pgn);
  const kind = guessKind(parsed.items, parsed.chapters);
  return {
    id,
    name: courseName(fileName),
    importedAt: now,
    kind,
    chapters: parsed.chapters.map((ch) => ({
      ...ch,
      target: guessTarget(kind, ch, parsed.items),
    })),
    items: parsed.items,
    skipped: parsed.skipped,
    pgn,
    fileName,
    parser: PARSER_VERSION,
  };
}

/** Reads a course's file again, keeping where each chapter goes (by its title). */
export function reread(c: Course, pgn: string): Course {
  const parsed = parseCourse(pgn);
  const targets = new Map(c.chapters.map((ch) => [ch.title, ch.target]));
  const ids = new Set(parsed.items.map((i) => i.id));
  const resolved = Object.fromEntries(
    Object.entries(c.resolved ?? {}).filter(([k]) => ids.has(k)),
  );
  return {
    ...c,
    chapters: parsed.chapters.map((ch) => ({
      ...ch,
      target: targets.get(ch.title) ?? guessTarget(c.kind, ch, parsed.items),
    })),
    items: parsed.items,
    skipped: parsed.skipped,
    resolved,
    pgn,
    parser: PARSER_VERSION,
  };
}

/** Imported with an older version of the app, without the file kept: importing it again gives the better reading. */
export const needsReimport = (c: Course) =>
  (c.parser ?? 1) < PARSER_VERSION && !c.pgn;

/** Puzzle ids from courses carry the course: "c:<course>:<item>". */
export const itemKey = (course: Course, item: CourseItem) =>
  `c:${course.id}:${item.id}`;

// ---- Endgames: material decides the section ----

interface Side {
  pieces: string; // sorted, without the king: "RP", "Q", ""
  pawns: string[]; // squares
}

function material(fen: string): { white: Side; black: Side } {
  const board = fen.split(" ")[0];
  const white: Side = { pieces: "", pawns: [] };
  const black: Side = { pieces: "", pawns: [] };
  board.split("/").forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        f += Number(ch);
        continue;
      }
      const sq = "abcdefgh"[f] + (8 - r);
      const side = ch === ch.toUpperCase() ? white : black;
      const p = ch.toUpperCase();
      if (p === "P") side.pawns.push(sq);
      if (p !== "K") side.pieces += p;
      f++;
    }
  });
  const order = "QRBNP";
  for (const s of [white, black])
    s.pieces = [...s.pieces]
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .join("");
  return { white, black };
}

const VALUE: Record<string, number> = { Q: 9, R: 5, B: 3, N: 3, P: 1 };
const worth = (s: string) => [...s].reduce((n, p) => n + VALUE[p], 0);

/** The endgame section for a position, from the material on the board. */
export function sectionForFen(fen: string): string {
  const m = material(fen);
  const [strong, weak, strongColor] =
    worth(m.white.pieces) >= worth(m.black.pieces)
      ? [m.white, m.black, "white"]
      : [m.black, m.white, "black"];
  const S = strong.pieces;
  const W = weak.pieces;
  const pieces = (s: string) => s.replace(/P/g, "");
  const pawnsOnly = !pieces(S) && !pieces(W);
  if (pawnsOnly) {
    const total = S.length + W.length;
    if (total === 1) return "key-squares";
    if (W.length === 0 && S.length === 2) return "two-pawns";
    return "pawn-endings";
  }
  if (pieces(S) === "Q" && !pieces(W) && W.length) return "queen-v-pawn";
  if (pieces(S) === "Q" && !W && !S.includes("P")) return "queen-mate";
  if (pieces(S) === "R" && !W && !S.includes("P")) return "rook-mate";
  if (pieces(S) === "R" && !pieces(W)) return "rook-v-pawn";
  if (pieces(S) === "R" && pieces(W) === "R") {
    if (S === "RP" && W === "R") {
      const sq = strong.pawns[0];
      const rank = Number(sq[1]);
      const rel = strongColor === "white" ? rank : 9 - rank;
      return rel >= 7 ? "lucena" : "philidor";
    }
    if (S === "RPP" && W === "R") return "rook-technique";
    return "rook-endings";
  }
  if (S === "BP" && !W) return "bishop-pawn";
  if (S === "NP" && !W) return "knight-pawn";
  if (/^[BN]$/.test(pieces(S)) && !pieces(W)) return "piece-v-pawn";
  if (pieces(S) === "B" && pieces(W) === "B") return "bishop-endings";
  if (/^[BN]$/.test(pieces(S)) && /^[BN]$/.test(pieces(W)))
    return "minor-pieces";
  return "material";
}

function drillFrom(course: Course, item: CourseItem, chapter: string): Drill {
  const r = course.resolved?.[item.id];
  return {
    id: itemKey(course, item),
    title: item.title === chapter ? item.title : `${item.title}`,
    fen: item.fen,
    side: r?.side ?? item.side,
    goal: r?.goal ?? "win",
    hold: r?.goal === "draw" ? 10 : undefined,
    task: `${course.name} · ${chapter}.`,
    hint:
      item.notes[0]?.slice(0, 300) || `The book plays ${item.sans[0] ?? "on"}.`,
    course: {
      source: `${course.name} · ${chapter}`,
      sans: item.sans,
      notes: item.notes,
      bookFen: item.bookFen,
      pending: !r,
    },
  };
}

// ---- Puzzles from courses ----

export function puzzleFrom(
  course: Course,
  item: CourseItem,
  theme: string,
): Puzzle {
  return {
    id: itemKey(course, item),
    rating: 0,
    fen: item.fen,
    solution: item.moves,
    themes: [theme],
    course: {
      source: `${course.name} · ${course.chapters[item.chapter]?.title ?? ""}`,
      title: item.title,
      notes: item.notes,
      sans: item.sans,
      alts: item.alts,
      bookFen: item.bookFen,
    },
  };
}

let matePool: Record<string, Puzzle[]> = {};
let tacticPool: Record<string, { learn: TPuzzle[]; test: TPuzzle[] }> = {};
let tacticLessons: Record<string, CourseLesson[]> = {};
let tacticTests: CourseTacticTest[] = [];
let tacticChapters: CourseTacticChapter[] = [];

/** A motif of your courses, played in the author's order as bonus practice (outside the path, no rating). */
export interface CourseTacticChapter {
  theme: string;
  name: string;
  source: string;
}
export const courseTacticChapters = () =>
  tacticChapters.filter(
    (c) =>
      courseTacticIds(c.theme).length || courseTacticLessons(c.theme).length,
  );
let tpuzzles = new Map<string, TPuzzle>();
setLocalPuzzleSource((id) => tpuzzles.get(id));

export interface CourseTacticTest {
  id: string;
  title: string;
  source: string;
  ids: string[];
}

/** Your course's positions for a tactics motif: the examples (Learn) and the chapter's test positions (Mix). */
export const courseTactics = (theme: string) =>
  tacticPool[theme] ?? { learn: [], test: [] };
export const courseTacticIds = (theme: string) => {
  const p = tacticPool[theme];
  return p ? [...p.learn, ...p.test].map((x) => x.id) : [];
};
export const courseTacticLessons = (theme: string) =>
  tacticLessons[theme] ?? [];
/** Mixed tests from your courses (the motif is not named). */
export const courseTacticTests = () => tacticTests;

function tpuzzleFrom(
  course: Course,
  item: CourseItem,
  source: string,
): TPuzzle {
  return {
    id: itemKey(course, item),
    rating: 0,
    themes: [],
    solution: item.moves,
    sans: [],
    fen: item.fen,
    course: {
      source,
      title: item.title,
      notes: item.notes,
      sans: item.sans,
      alts: item.alts,
      bookFen: item.bookFen,
    },
  };
}

/** Your own positions for a puzzle test (mating patterns), in course order. */
export const coursePuzzlesFor = (theme: string) => matePool[theme] ?? [];

function slugTheme(course: Course, ch: CourseChapter) {
  return `c:${course.id}:ch${ch.index}`;
}

/** Puts every course into the track (called after loading, saving or changing a mapping). */
export function applyCourses() {
  const extra: CurriculumExtra = {
    drills: {},
    lessons: {},
    stages: [],
    groups: [],
  };
  const pool: Record<string, Puzzle[]> = {};
  const tactics: Record<string, { learn: TPuzzle[]; test: TPuzzle[] }> = {};
  const tLessons: Record<string, CourseLesson[]> = {};
  const chapters: CourseTacticChapter[] = [];
  const tests: CourseTacticTest[] = [];
  const byId = new Map<string, TPuzzle>();
  for (const course of cache) {
    const testSections: Stage["sections"] = [];
    const newTests: PuzzleTest[] = [];
    for (const ch of course.chapters) {
      const items = course.items.filter((i) => i.chapter === ch.index);
      const t = ch.target;
      if (t.to === "endgames") {
        for (const item of items) {
          const sec = sectionForFen(item.fen);
          if (item.kind === "lesson") {
            const lesson: CourseLesson = {
              id: itemKey(course, item),
              title: item.title,
              fen: item.fen,
              notes: item.notes,
              sans: item.sans,
              source: `${course.name} · ${ch.title}`,
            };
            extra.lessons[sec] ??= [];
            extra.lessons[sec].push(lesson);
          } else {
            extra.drills[sec] ??= [];
            extra.drills[sec].push(drillFrom(course, item, ch.title));
          }
        }
      } else if (t.to === "endgame-test") {
        const drills = items
          .filter((i) => i.kind === "puzzle")
          .map((i) => drillFrom(course, i, ch.title));
        if (drills.length)
          testSections.push({
            id: `${course.id}-ch${ch.index}`,
            title: ch.title,
            level: 2,
            rule: `${drills.length} positions from ${course.name}, in mixed order. Nobody tells you which rule applies.`,
            drills,
            learn: [],
          });
      } else if (
        t.to === "tactic" ||
        t.to === "tactic-new" ||
        t.to === "tactic-test"
      ) {
        const source = `${course.name} · ${ch.title}`;
        const puzzleItems = items
          .filter((i) => i.kind === "puzzle")
          .map((item) => ({ item, p: tpuzzleFrom(course, item, source) }));
        const ps = puzzleItems.map(({ p }) => p);
        for (const p of ps) byId.set(p.id, p);
        if (t.to === "tactic-test") {
          if (ps.length)
            tests.push({
              id: `${course.id}:ch${ch.index}`,
              title: titleCase(ch.title),
              source: course.name,
              ids: ps.map((p) => p.id),
            });
          continue;
        }
        const theme = t.to === "tactic" ? t.theme : slugTheme(course, ch);
        if (!chapters.some((c) => c.theme === theme))
          chapters.push({
            theme,
            name:
              t.to === "tactic"
                ? (motifByTheme(t.theme)?.name ?? titleCase(ch.title))
                : titleCase(ch.title),
            source: course.name,
          });
        tactics[theme] ??= { learn: [], test: [] };
        const pool2 = tactics[theme];
        for (const item of items) {
          if (item.kind !== "lesson") continue;
          tLessons[theme] ??= [];
          tLessons[theme].push({
            id: itemKey(course, item),
            title: item.title,
            fen: item.fen,
            notes: item.notes,
            sans: item.sans,
            source,
          });
        }
        for (const { item, p } of puzzleItems) {
          p.themes = [theme];
          (item.test ? pool2.test : pool2.learn).push(p);
        }
      } else if (t.to === "mate" || t.to === "mate-new") {
        const theme = t.to === "mate" ? t.theme : slugTheme(course, ch);
        const puzzles = items
          .filter((i) => i.kind === "puzzle")
          .map((i) => puzzleFrom(course, i, theme));
        pool[theme] ??= [];
        pool[theme].push(...puzzles);
        if (t.to === "mate-new" && puzzles.length)
          newTests.push({
            theme,
            title: titleCase(ch.title),
            level: 2,
            size: puzzles.length,
            about: `${puzzles.length} positions from ${course.name}.`,
            courseOnly: true,
          });
      }
    }
    if (testSections.length)
      extra.stages.push({
        id: `${course.id}-tests`,
        title: `Tests · ${course.name}`,
        lead: "The tests from your course, judged by the tablebase. The book line explains afterwards.",
        sections: testSections,
      });
    if (newTests.length)
      extra.groups.push({
        id: `${course.id}-patterns`,
        title: `Patterns · ${course.name}`,
        lead: "Patterns from your course without a Lichess theme: a test of the course’s own positions.",
        tests: newTests,
      });
  }
  matePool = pool;
  tacticPool = tactics;
  tacticLessons = tLessons;
  tacticTests = tests;
  tpuzzles = byId;
  tacticChapters = chapters;
  setCurriculumExtra(extra);
  for (const f of listeners) f();
}

const titleCase = (s: string) =>
  s === s.toUpperCase()
    ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
    : s;

const listeners = new Set<() => void>();
export function onCoursesChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Saves what the tablebase said about an endgame position, so the drill keeps its goal. */
export async function saveResolution(
  drillId: string,
  side: "white" | "black",
  goal: "win" | "draw",
) {
  const [, courseId, itemId] = drillId.split(":");
  const c = cache.find((x) => x.id === courseId);
  if (!c) return;
  await saveCourse({
    ...c,
    resolved: { ...c.resolved, [itemId]: { side, goal } },
  });
}

export const isCourseId = (id: string) => id.startsWith("c:");

let version = 0;
listeners.add(() => version++);

/** Re-renders when courses are loaded, imported, changed or deleted. */
export function useCoursesVersion(): number {
  return useSyncExternalStore(onCoursesChange, () => version);
}
