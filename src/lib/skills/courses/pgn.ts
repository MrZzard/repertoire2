// Reads a course from a PGN file: chapters, lessons (text only) and puzzles (a position and the moves that solve it).
// Works with the common course layouts: one game per position, the chapter either in every game's White tag with the
// lesson title in Black (Chessable style), or in a numbered White tag that opens each chapter ("2. PIN", "12.DOUBLE
// ATTACK", ChessMood style).

import type { Position } from "chessops/chess";
import { makeFen } from "chessops/fen";
import {
  type ChildNode,
  type Node,
  type PgnNodeData,
  parsePgn,
  startingPosition,
} from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import type { Move } from "chessops/types";
import { makeUci } from "chessops/util";
import type { Side } from "../../chess/chess";

export interface CourseShape {
  orig: string;
  dest?: string;
  brush: "green" | "red" | "blue" | "yellow";
}

export interface CourseItem {
  /** Stable across imports of the same file: from the position and the moves. */
  id: string;
  chapter: number;
  title: string;
  kind: "lesson" | "puzzle";
  /** Start position (full FEN). */
  fen: string;
  /** The side that solves: the side to move at the start. */
  side: Side;
  /** What you play (UCI) from fen: at most three of your moves, ending with yours. */
  moves: string[];
  /** The whole book line (SAN) from bookFen, shown afterwards. */
  sans: string[];
  /** The diagram as in the book (before the opponent's mistake, when the puzzle starts after it). */
  bookFen?: string;
  /** Other moves that also solve, by half-move index of moves: the author's variations at your move that are not
   *  marked as mistakes and do not lose ("1. Qd6 (1. Qd3)"). */
  alts: Record<number, string[]>;
  /** The author's text, in order: before the moves, then after a move ("12... Kxh8: ..."). */
  notes: string[];
  /** The author's arrows and marked squares. */
  shapes: CourseShape[];
  /** The line ends in mate. */
  mate: boolean;
  /** A test position (title "Test", "Final Test" ...). */
  test: boolean;
  pieces: number;
}

export interface CourseChapter {
  index: number;
  title: string;
}

export interface ParsedCourse {
  chapters: CourseChapter[];
  items: CourseItem[];
  /** Games that could not be read (illegal position or first move). */
  skipped: number;
}

const BAD_NAGS = new Set([2, 4, 6]); // ?, ??, ?!
const GOOD_NAGS = new Set([1, 3, 5]); // !, !!, !?
/** Bump when the reading changes: courses imported before are read again from their PGN. */
export const PARSER_VERSION = 2;
const MAX_SOLVER_MOVES = 3;

export function cleanComment(text: string): string {
  return (
    text
      .replace(/\[%[^\]]*\]/g, " ")
      // Chessable markup: headings, brackets, quotes, diagrams.
      .replace(/@@HeaderStart@@(.*?)@@HeaderEnd@@/g, "$1 — ")
      .replace(/@@StartBracket@@\s*/g, "(")
      .replace(/\s*@@EndBracket@@/g, ")")
      .replace(/@@StartFEN@@.*?@@EndFEN@@/g, " ")
      .replace(/@@StartBlockQuote@@/g, "“")
      .replace(/@@EndBlockQuote@@/g, "”")
      .replace(/@@[A-Za-z]+@@/g, " ")
      .replace(/\[#\]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s+([.,;:!?)”])/g, "$1")
      .trim()
  );
}

function shapesOf(text: string): CourseShape[] {
  const out: CourseShape[] = [];
  const brush = (c: string): CourseShape["brush"] =>
    c === "R" ? "red" : c === "B" ? "blue" : c === "Y" ? "yellow" : "green";
  for (const m of text.matchAll(/\[%(cal|csl)\s+([^\]]+)\]/g)) {
    for (const t of m[2].split(",")) {
      const s = t.trim();
      if (m[1] === "cal" && /^[RGBY][a-h][1-8][a-h][1-8]$/.test(s))
        out.push({
          brush: brush(s[0]),
          orig: s.slice(1, 3),
          dest: s.slice(3, 5),
        });
      if (m[1] === "csl" && /^[RGBY][a-h][1-8]$/.test(s))
        out.push({ brush: brush(s[0]), orig: s.slice(1, 3) });
    }
  }
  return out;
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++)
    h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** A White tag that opens a chapter: "2. PIN", "12.DOUBLE ATTACK", "31. Boden't Mate", "Blackburne's Mate". */
function chapterHeader(white: string): string | null {
  const m = white.match(/^\s*(\d{1,3})\s*\.\s*(.+)$/);
  if (m && /[A-Za-z]/.test(m[2]))
    return m[2].replace(/\s+(intro|into)$/i, "").trim();
  // An unnumbered pattern name ("Blackburne's Mate"), not a lesson title ("Windmill + Mate", "Decoy and Mate").
  const t = white.trim();
  if (
    /\bmate$/i.test(t) &&
    t.split(/\s+/).length <= 4 &&
    !/(\band\b|\+|\bwith\b|^(intro|example|exampel|test))/i.test(t)
  )
    return t;
  return null;
}

const isTestTitle = (t: string) =>
  /^\s*(final |basic |second |first )?test\b/i.test(t);

export function parseCourse(pgn: string): ParsedCourse {
  const games = parsePgn(pgn);
  const tag = (g: (typeof games)[number], k: string) => {
    const v = g.headers.get(k)?.trim() ?? "";
    return v === "?" ? "" : v;
  };
  // Chessable style: the same White tag on many games in a row, and a title in Black.
  // ChessMood style instead when several White tags are numbered chapter headings.
  const withBlack = games.filter((g) => tag(g, "Black")).length;
  const numbered = games.filter((g) =>
    /^\s*\d{1,3}\s*\.\s*[A-Za-z]/.test(tag(g, "White")),
  ).length;
  const chessable = withBlack > games.length * 0.5 && numbered < 3;

  const chapters: CourseChapter[] = [];
  const items: CourseItem[] = [];
  let skipped = 0;
  const chapterFor = (title: string) => {
    const last = chapters[chapters.length - 1];
    if (last && last.title === title) return last.index;
    chapters.push({ index: chapters.length, title });
    return chapters.length - 1;
  };
  let current = -1;

  for (const g of games) {
    const white = tag(g, "White");
    let title: string;
    if (chessable) {
      current = chapterFor(white || "Course");
      title = tag(g, "Black") || white;
    } else {
      const head = chapterHeader(white);
      if (head) current = chapterFor(head);
      else if (current < 0) current = chapterFor(white || "Course");
      title = head ? "Introduction" : white || `Position ${items.length + 1}`;
    }

    const setup = startingPosition(g.headers);
    if (setup.isErr) {
      skipped++;
      continue;
    }
    const start = setup.unwrap();
    const fen = makeFen(start.toSetup());
    const side: Side = start.turn;
    const notes: string[] = [];
    const shapes: CourseShape[] = [];
    const gameComments = (g.comments ?? []).join(" ");
    shapes.push(...shapesOf(gameComments));
    if (cleanComment(gameComments)) notes.push(cleanComment(gameComments));

    // Main line, with the author's text, until the first move this app cannot read ("--", "Z0", a typo).
    const pos = start.clone();
    const plies: {
      move: Move;
      uci: string;
      san: string;
      bad: boolean;
      alts: { uci: string; bad: boolean }[];
    }[] = [];
    let node: Node<PgnNodeData> = g.moves;
    let unreadable = false;
    while (node.children.length) {
      const [main, ...variations] = node.children as ChildNode<PgnNodeData>[];
      const alts: { uci: string; bad: boolean }[] = [];
      for (const v of variations) {
        const m = parseSan(pos, v.data.san);
        if (m)
          alts.push({
            uci: makeUci(m),
            bad:
              !!v.data.nags?.some((n) => BAD_NAGS.has(n)) ||
              !lineIsSound(pos.clone(), v),
          });
      }
      const m = parseSan(pos, main.data.san);
      if (!m) {
        unreadable = true;
        break;
      }
      const uci = makeUci(m);
      const san = makeSanAndPlay(pos, m);
      plies.push({
        move: m,
        uci,
        san,
        bad: !!main.data.nags?.some((n) => BAD_NAGS.has(n)),
        alts,
      });
      const text = [
        ...(main.data.startingComments ?? []),
        ...(main.data.comments ?? []),
      ].join(" ");
      shapes.push(...shapesOf(text));
      const clean = cleanComment(text);
      if (clean)
        notes.push(`${moveNumber(plies.length - 1, side)}${san}: ${clean}`);
      node = main;
    }
    if (
      unreadable &&
      plies.length === 0 &&
      node.children[0]?.data.san !== "--"
    ) {
      // A real move that cannot be played from this position: the game is broken.
      skipped++;
      continue;
    }
    const sans = plies.map((p) => p.san);

    // A whole game from the first move is something to read, not a puzzle.
    const fromStart = !g.headers.get("FEN");
    // Many courses start with the mistake you punish ("1... Nxe3? 2. Bd2"): the puzzle starts after it.
    const evals = (gameComments.match(/\[%evp\s+([^\]]+)\]/)?.[1] ?? "")
      .split(",")
      .map(Number);
    const swing =
      evals.length >= 4 && evals.every((n) => Number.isFinite(n))
        ? (evals[3] - evals[2]) * (side === "white" ? 1 : -1)
        : 0;
    const offset = plies.length >= 2 && (plies[0].bad || swing <= -150) ? 1 : 0;
    const puzzlePos = start.clone();
    for (let i = 0; i < offset; i++) puzzlePos.play(plies[i].move);
    // The solution: at most three of your moves, ending with yours (the rest is shown afterwards).
    let line = plies.slice(offset);
    // A mating line is played to the mate (up to six moves); other lines stop after your third move.
    const toMate =
      line.length <= 11 && line[line.length - 1]?.san.includes("#");
    if (!toMate) line = line.slice(0, MAX_SOLVER_MOVES * 2 - 1);
    if (line.length % 2 === 0) line = line.slice(0, -1);
    const moves = fromStart ? [] : line.map((p) => p.uci);
    const alts: Record<number, string[]> = {};
    // Only at your first move: later variations in a course mostly show what happens after a lesser try.
    line.forEach((p, i) => {
      if (i !== 0) return;
      const ok = p.alts.filter((a) => !a.bad).map((a) => a.uci);
      if (ok.length) alts[i] = ok;
    });
    const puzzleFen = makeFen(puzzlePos.toSetup());

    const kind: CourseItem["kind"] = moves.length ? "puzzle" : "lesson";
    if (
      kind === "lesson" &&
      !notes.length &&
      !sans.length &&
      !isTestTitle(title)
    ) {
      // A diagram without moves or text (an intro position): nothing to train.
      continue;
    }
    items.push({
      id: hash(`${fen}|${plies.map((p) => p.uci).join(" ")}|${title}`),
      chapter: current,
      title,
      kind,
      fen: kind === "puzzle" ? puzzleFen : fen,
      side: kind === "puzzle" ? puzzlePos.turn : side,
      moves,
      sans,
      bookFen: fen,
      alts,
      notes,
      shapes,
      mate: sans.length > 0 && sans[sans.length - 1].includes("#"),
      test: isTestTitle(title) || isTestTitle(chapters[current]?.title ?? ""),
      pieces: fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length,
    });
  }
  return { chapters, items, skipped };
}

function moveNumber(ply: number, first: Side): string {
  const n = Math.floor((ply + (first === "black" ? 1 : 0)) / 2) + 1;
  const white = (ply % 2 === 0) === (first === "white");
  return white ? `${n}. ` : `${n}... `;
}

/** A variation at your first move counts as another solution only when it mates or the author marks it good (!, !!,
 *  !?): an unmarked variation is as often the tempting move that fails. */
function lineIsSound(pos: Position, start: ChildNode<PgnNodeData>): boolean {
  if (start.data.nags?.some((x) => GOOD_NAGS.has(x))) return true;
  let n: ChildNode<PgnNodeData> | undefined = start;
  while (n) {
    const m = parseSan(pos, n.data.san);
    if (!m) return false;
    pos.play(m);
    if (pos.isCheckmate()) return true;
    n = n.children[0] as ChildNode<PgnNodeData> | undefined;
  }
  return false;
}
