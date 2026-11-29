// Your own courses: imported PGN files, kept on this device only (IndexedDB), never in the app's code or repository.
// Each chapter is linked to a place in the existing track; the links are guessed at import and can be changed.

import { useSyncExternalStore } from 'react';
import { createStore, del as idbDel, get as idbGet, keys as idbKeys, set as idbSet } from 'idb-keyval';
import { setCurriculumExtra, type CourseLesson, type CurriculumExtra, type Drill, type PuzzleTest, type Stage } from '../endgames/curriculum';
import type { Puzzle } from '../endgames/puzzles';
import { parseCourse, type CourseChapter, type CourseItem } from './pgn';

export type CourseKind = 'endgames' | 'mates' | 'tactics';

/** Where a chapter goes.
 *  - endgames: each position into the endgame section that fits its material.
 *  - endgame-test: a test stage at the end of the endgame path (positions mixed, nobody tells you the rule).
 *  - mate: into the mating-pattern test of that Lichess theme (your positions first, then Lichess).
 *  - mate-new: a new pattern test made of the chapter's own positions.
 *  - tactic / tactic-new: the tactics path (motif theme or a new motif).
 *  - skip: left out. */
export type ChapterTarget =
  | { to: 'endgames' }
  | { to: 'endgame-test' }
  | { to: 'mate'; theme: string }
  | { to: 'mate-new' }
  | { to: 'tactic'; theme: string }
  | { to: 'tactic-new' }
  | { to: 'skip' };

export interface MappedChapter extends CourseChapter {
  target: ChapterTarget;
}

export interface Course {
  id: string;
  name: string;
  importedAt: number;
  kind: CourseKind;
  chapters: MappedChapter[];
  items: CourseItem[];
  skipped: number;
  /** Side and goal of endgame positions, once the tablebase or engine has told (saved so it is asked once). */
  resolved?: Record<string, { side: 'white' | 'black'; goal: 'win' | 'draw' }>;
}

const idb = typeof indexedDB !== 'undefined' ? createStore('repertoire2-courses', 'courses') : undefined;
let cache: Course[] = [];

export const courses = () => cache;

export async function loadCourses(): Promise<Course[]> {
  if (!idb) return cache;
  const out: Course[] = [];
  for (const k of await idbKeys(idb).catch(() => [])) {
    const c = (await idbGet(k, idb).catch(() => undefined)) as Course | undefined;
    if (c?.items) out.push(c);
  }
  cache = out.sort((a, b) => a.importedAt - b.importedAt);
  applyCourses();
  return cache;
}

export async function saveCourse(c: Course) {
  cache = [...cache.filter((x) => x.id !== c.id), c].sort((a, b) => a.importedAt - b.importedAt);
  applyCourses();
  if (idb) await idbSet(c.id, c, idb);
}

export async function deleteCourse(id: string) {
  cache = cache.filter((c) => c.id !== id);
  applyCourses();
  if (idb) await idbDel(id, idb);
}

// ---- Import ----

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/\.pgn$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'course';

export function courseName(fileName: string) {
  return fileName
    .replace(/\.pgn$/i, '')
    .replace(/^[0-9a-f]{8}-/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function guessKind(items: CourseItem[], chapters: CourseChapter[]): CourseKind {
  const puzzles = items.filter((i) => i.kind === 'puzzle');
  const small = puzzles.filter((i) => i.pieces <= 7).length;
  const mateChapters = chapters.filter((c) => /\bmate\b/i.test(c.title)).length;
  if (chapters.length && mateChapters >= chapters.length * 0.6) return 'mates';
  if (puzzles.length && small >= puzzles.length * 0.6) return 'endgames';
  return 'tactics';
}

/** Named mates → Lichess themes with a test in the endgame screen. */
const MATE_THEMES: [RegExp, string][] = [
  [/epa(ul|lu)et/i, 'epauletteMate'],
  [/swallow/i, 'swallowstailMate'],
  [/cozio|dovetail/i, 'dovetailMate'],
  [/kill\s*box/i, 'killBoxMate'],
  [/triangle/i, 'triangleMate'],
  [/balestra/i, 'balestraMate'],
  [/back[\s-]*rank/i, 'backRankMate'],
  [/blind\s*swine/i, 'blindSwineMate'],
  [/opera/i, 'operaMate'],
  [/pillsbury/i, 'pillsburysMate'],
  [/morphy/i, 'morphysMate'],
  [/corner/i, 'cornerMate'],
  [/anastasia/i, 'anastasiaMate'],
  [/arabian/i, 'arabianMate'],
  [/vukovi/i, 'vukovicMate'],
  [/hook/i, 'hookMate'],
  [/bod[eo]n/i, 'bodenMate'],
  [/smother/i, 'smotheredMate'],
  [/double\s*bishop/i, 'doubleBishopMate'],
];

export function guessMateTheme(title: string): string | null {
  return MATE_THEMES.find(([re]) => re.test(title))?.[1] ?? null;
}

/** Tactics chapters → Lichess motif themes (used by the tactics path). */
const TACTIC_THEMES: [RegExp, string | null][] = [
  [/mixed|notice|key questions|counter-tactic/i, null],
  [/skewer/i, 'skewer'],
  [/x-?ray/i, 'xRayAttack'],
  [/\bpin/i, 'pin'],
  [/fork|double attack/i, 'fork'],
  [/annihilat|destroy/i, 'capturingDefender'],
  [/deflect/i, 'deflection'],
  [/double check/i, 'doubleCheck'],
  [/discovered/i, 'discoveredAttack'],
  [/decoy|attraction/i, 'attraction'],
  [/intermediate|zwischen|intermezzo/i, 'intermezzo'],
  [/interfer/i, 'interference'],
  [/clearance/i, 'clearance'],
  [/promotion/i, 'advancedPawn'],
  [/sacrific|bomb/i, 'sacrifice'],
];

export function guessTarget(kind: CourseKind, chapter: CourseChapter, items: CourseItem[]): ChapterTarget {
  const mine = items.filter((i) => i.chapter === chapter.index);
  const puzzles = mine.filter((i) => i.kind === 'puzzle');
  if (kind === 'endgames') {
    if (!mine.length) return { to: 'skip' };
    if (/test/i.test(chapter.title)) return { to: 'endgame-test' };
    return { to: 'endgames' };
  }
  if (!puzzles.length) return { to: 'skip' };
  if (kind === 'mates') {
    const theme = guessMateTheme(chapter.title);
    return theme ? { to: 'mate', theme } : { to: 'mate-new' };
  }
  const hit = TACTIC_THEMES.find(([re]) => re.test(chapter.title));
  if (hit) return hit[1] ? { to: 'tactic', theme: hit[1] } : { to: 'tactic-new' };
  return { to: 'tactic-new' };
}

export function importCourse(fileName: string, pgn: string, now = Date.now()): Course {
  const parsed = parseCourse(pgn);
  const kind = guessKind(parsed.items, parsed.chapters);
  let id = `c-${slug(courseName(fileName))}`;
  while (cache.some((c) => c.id === id)) id += '-2';
  return {
    id,
    name: courseName(fileName),
    importedAt: now,
    kind,
    chapters: parsed.chapters.map((ch) => ({ ...ch, target: guessTarget(kind, ch, parsed.items) })),
    items: parsed.items,
    skipped: parsed.skipped,
  };
}

/** Puzzle ids from courses carry the course: "c:<course>:<item>". */
export const itemKey = (course: Course, item: CourseItem) => `c:${course.id}:${item.id}`;

// ---- Endgames: material decides the section ----

interface Side {
  pieces: string; // sorted, without the king: "RP", "Q", ""
  pawns: string[]; // squares
}

function material(fen: string): { white: Side; black: Side } {
  const board = fen.split(' ')[0];
  const white: Side = { pieces: '', pawns: [] };
  const black: Side = { pieces: '', pawns: [] };
  board.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        f += Number(ch);
        continue;
      }
      const sq = 'abcdefgh'[f] + (8 - r);
      const side = ch === ch.toUpperCase() ? white : black;
      const p = ch.toUpperCase();
      if (p === 'P') side.pawns.push(sq);
      if (p !== 'K') side.pieces += p;
      f++;
    }
  });
  const order = 'QRBNP';
  for (const s of [white, black]) s.pieces = [...s.pieces].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join('');
  return { white, black };
}

const VALUE: Record<string, number> = { Q: 9, R: 5, B: 3, N: 3, P: 1 };
const worth = (s: string) => [...s].reduce((n, p) => n + VALUE[p], 0);

/** The endgame section for a position, from the material on the board. */
export function sectionForFen(fen: string): string {
  const m = material(fen);
  const [strong, weak, strongColor] = worth(m.white.pieces) >= worth(m.black.pieces) ? [m.white, m.black, 'white'] : [m.black, m.white, 'black'];
  const S = strong.pieces;
  const W = weak.pieces;
  const pieces = (s: string) => s.replace(/P/g, '');
  const pawnsOnly = !pieces(S) && !pieces(W);
  if (pawnsOnly) {
    const total = S.length + W.length;
    if (total === 1) return 'key-squares';
    if (W.length === 0 && S.length === 2) return 'two-pawns';
    return 'pawn-endings';
  }
  if (pieces(S) === 'Q' && !pieces(W) && W.length) return 'queen-v-pawn';
  if (pieces(S) === 'Q' && !W && !S.includes('P')) return 'queen-mate';
  if (pieces(S) === 'R' && !W && !S.includes('P')) return 'rook-mate';
  if (pieces(S) === 'R' && !pieces(W)) return 'rook-v-pawn';
  if (pieces(S) === 'R' && pieces(W) === 'R') {
    if (S === 'RP' && W === 'R') {
      const sq = strong.pawns[0];
      const rank = Number(sq[1]);
      const rel = strongColor === 'white' ? rank : 9 - rank;
      return rel >= 7 ? 'lucena' : 'philidor';
    }
    if (S === 'RPP' && W === 'R') return 'rook-technique';
    return 'rook-endings';
  }
  if (S === 'BP' && !W) return 'bishop-pawn';
  if (S === 'NP' && !W) return 'knight-pawn';
  if (/^[BN]$/.test(pieces(S)) && !pieces(W)) return 'piece-v-pawn';
  if (pieces(S) === 'B' && pieces(W) === 'B') return 'bishop-endings';
  if (/^[BN]$/.test(pieces(S)) && /^[BN]$/.test(pieces(W))) return 'minor-pieces';
  return 'material';
}

function drillFrom(course: Course, item: CourseItem, chapter: string): Drill {
  const r = course.resolved?.[item.id];
  return {
    id: itemKey(course, item),
    title: item.title === chapter ? item.title : `${item.title}`,
    fen: item.fen,
    side: r?.side ?? item.side,
    goal: r?.goal ?? 'win',
    hold: r?.goal === 'draw' ? 10 : undefined,
    task: `${course.name} · ${chapter}.`,
    hint: item.notes[0]?.slice(0, 300) || `The book plays ${item.sans[0] ?? 'on'}.`,
    course: { source: `${course.name} · ${chapter}`, sans: item.sans, notes: item.notes, pending: !r },
  };
}

// ---- Puzzles from courses ----

export function puzzleFrom(course: Course, item: CourseItem, theme: string): Puzzle {
  return {
    id: itemKey(course, item),
    rating: 0,
    fen: item.fen,
    solution: item.moves,
    themes: [theme],
    course: { source: `${course.name} · ${course.chapters[item.chapter]?.title ?? ''}`, title: item.title, notes: item.notes, sans: item.sans, alts: item.alts },
  };
}

let matePool: Record<string, Puzzle[]> = {};

/** Your own positions for a puzzle test (mating patterns), in course order. */
export const coursePuzzlesFor = (theme: string) => matePool[theme] ?? [];

function slugTheme(course: Course, ch: CourseChapter) {
  return `c:${course.id}:ch${ch.index}`;
}

/** Puts every course into the track (called after loading, saving or changing a mapping). */
export function applyCourses() {
  const extra: CurriculumExtra = { drills: {}, lessons: {}, stages: [], groups: [] };
  const pool: Record<string, Puzzle[]> = {};
  for (const course of cache) {
    const testSections: Stage['sections'] = [];
    const newTests: PuzzleTest[] = [];
    for (const ch of course.chapters) {
      const items = course.items.filter((i) => i.chapter === ch.index);
      const t = ch.target;
      if (t.to === 'endgames') {
        for (const item of items) {
          const sec = sectionForFen(item.fen);
          if (item.kind === 'lesson') {
            const lesson: CourseLesson = { id: itemKey(course, item), title: item.title, fen: item.fen, notes: item.notes, source: `${course.name} · ${ch.title}` };
            (extra.lessons[sec] ??= []).push(lesson);
          } else (extra.drills[sec] ??= []).push(drillFrom(course, item, ch.title));
        }
      } else if (t.to === 'endgame-test') {
        const drills = items.filter((i) => i.kind === 'puzzle').map((i) => drillFrom(course, i, ch.title));
        if (drills.length)
          testSections.push({
            id: `${course.id}-ch${ch.index}`,
            title: ch.title,
            level: 2,
            rule: `${drills.length} positions from ${course.name}, in mixed order. Nobody tells you which rule applies.`,
            drills,
            learn: [],
          });
      } else if (t.to === 'mate' || t.to === 'mate-new') {
        const theme = t.to === 'mate' ? t.theme : slugTheme(course, ch);
        const puzzles = items.filter((i) => i.kind === 'puzzle').map((i) => puzzleFrom(course, i, theme));
        (pool[theme] ??= []).push(...puzzles);
        if (t.to === 'mate-new' && puzzles.length)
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
      extra.stages.push({ id: `${course.id}-tests`, title: `Tests · ${course.name}`, lead: 'The tests from your course, judged by the tablebase. The book line explains afterwards.', sections: testSections });
    if (newTests.length)
      extra.groups.push({ id: `${course.id}-patterns`, title: `Patterns · ${course.name}`, lead: 'Patterns from your course without a Lichess theme: a test of the course’s own positions.', tests: newTests });
  }
  matePool = pool;
  setCurriculumExtra(extra);
  listeners.forEach((f) => f());
}

const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : s);

const listeners = new Set<() => void>();
export function onCoursesChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Saves what the tablebase said about an endgame position, so the drill keeps its goal. */
export async function saveResolution(drillId: string, side: 'white' | 'black', goal: 'win' | 'draw') {
  const [, courseId, itemId] = drillId.split(':');
  const c = cache.find((x) => x.id === courseId);
  if (!c) return;
  await saveCourse({ ...c, resolved: { ...c.resolved, [itemId]: { side, goal } } });
}

export const isCourseId = (id: string) => id.startsWith('c:');

let version = 0;
listeners.add(() => version++);

/** Re-renders when courses are loaded, imported, changed or deleted. */
export function useCoursesVersion(): number {
  return useSyncExternalStore(onCoursesChange, () => version);
}
