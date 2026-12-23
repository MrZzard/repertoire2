// The lines of a repertoire (or of one branch), each to its end, the most played first: for practising whole lines and
// for learning new moves.
//
// The first line follows the most played reply at every step. Each other line leaves an earlier one at some move, and
// comes in the order of how often you meet the position after that move. The share of games that follow a line to its
// very end would not do: every further move lowers it, so short rare lines would come before long popular ones.
//
// How often you meet a position is the product of the opponent's moves on the way, each as a share of the games in its
// position (the Lichess database as far as this device has looked positions up, otherwise your own games, otherwise
// each prepared reply equally often); your own moves count fully. A position reached by several move orders goes on
// from the most frequent one; each other move order gets a line of its own that runs through the transposition to an
// end, so every move of the repertoire is in at least one line.
import { getOrCreate } from "../util/maps";
import { isMine, movesAt, type Repertoire } from "./repertoire";

export interface LineStep {
  from: string;
  to: string;
  uci: string;
  san: string;
  comment?: string;
}

export interface PracticeLine {
  /** The moves from the start position to the end of the line. */
  steps: LineStep[];
  /** About which share of your games follow this line to its end. */
  reach: number;
  /** False when some position had no counts, so its replies were taken as equally often. */
  known: boolean;
  /** The step that transposes into a position another line goes on from. */
  via?: number;
}

/**
 * How often the opponent plays `san` at `key`, as a share of the games there: 0 when the position is known but the move
 * is not among the counted ones, undefined when nothing is known about the position.
 */
export type ShareOf = (key: string, san: string) => number | undefined;

/** A prepared reply nobody plays (in the counts) still comes up, last. */
const RARE = 0.001;

/** The factor of each move at `key`: 1 for your moves, the opponent's share for theirs. */
function factors(
  rep: Repertoire,
  key: string,
  shareOf: ShareOf,
): { f: Map<string, number>; known: boolean } {
  const moves = movesAt(rep, key);
  const f = new Map<string, number>();
  if (isMine(rep, key)) {
    for (const m of moves) f.set(m.uci, 1);
    return { f, known: true };
  }
  const shares = moves.map((m) => shareOf(key, m.san));
  if (shares.every((s) => s === undefined)) {
    for (const m of moves) f.set(m.uci, 1 / moves.length);
    return { f, known: moves.length <= 1 };
  }
  for (const [i, m] of moves.entries())
    f.set(m.uci, Math.max(shares[i] ?? 0, RARE));
  return { f, known: true };
}

type FactorsAt = (key: string) => ReturnType<typeof factors>;

function memoFactors(rep: Repertoire, shareOf: ShareOf): FactorsAt {
  const fac = new Map<string, ReturnType<typeof factors>>();
  return (key) => getOrCreate(fac, key, () => factors(rep, key, shareOf));
}

/** A position's most frequent way from the start: its reach, and the move that last led there on it. */
interface BestWay {
  reach: number;
  parent?: { from: string; step: LineStep };
}

/** The most frequent way to every position reachable from `start` (moves only make a line rarer, so the first time a
 *  position comes off the queue is its best way; equal ones keep the order they were found in, so the shortest move
 *  order wins a tie). */
function bestWays(
  rep: Repertoire,
  start: string,
  factorsAt: FactorsAt,
): Map<string, BestWay> {
  const best = new Map<string, BestWay>([[start, { reach: 1 }]]);
  const done = new Set<string>();
  const heap = new Heap();
  heap.push(1, start);
  // A position's first time off the heap carries its best reach.
  for (let top = heap.pop(); top !== undefined; top = heap.pop()) {
    const { key, r: reach } = top;
    if (done.has(key)) continue;
    done.add(key);
    const { f } = factorsAt(key);
    for (const m of movesAt(rep, key)) {
      if (done.has(m.to)) continue;
      const r = reach * (f.get(m.uci) ?? 0);
      const had = best.get(m.to);
      if (!had || r > had.reach) {
        best.set(m.to, {
          reach: r,
          parent: {
            from: key,
            step: {
              from: key,
              to: m.to,
              uci: m.uci,
              san: m.san,
              comment: m.comment,
            },
          },
        });
        heap.push(r, m.to);
      }
    }
  }
  return best;
}

/** About which share of your games reach each position from `start`, by its most frequent move order. */
export function positionReach(
  rep: Repertoire,
  start: string,
  shareOf: ShareOf,
): Map<string, number> {
  return new Map(
    [...bestWays(rep, start, memoFactors(rep, shareOf))].map(([key, w]) => [
      key,
      w.reach,
    ]),
  );
}

/** The move that last led to each position from `start` on its most frequent move order; none for `start` itself. */
export function lastMoves(
  rep: Repertoire,
  start: string,
  shareOf: ShareOf,
): Map<string, LineStep> {
  return new Map(
    [...bestWays(rep, start, memoFactors(rep, shareOf))].flatMap(([key, w]) =>
      w.parent ? [[key, w.parent.step] as const] : [],
    ),
  );
}

export function practiceLines(
  rep: Repertoire,
  start: string,
  shareOf: ShareOf,
): PracticeLine[] {
  const factorsAt = memoFactors(rep, shareOf);
  const best = bestWays(rep, start, factorsAt);

  /** Whether the move `uci` from `from` is the last one on the most frequent way to `to`. */
  const isTree = (from: string, uci: string, to: string) => {
    const parent = best.get(to)?.parent;
    return parent?.from === from && parent.step.uci === uci;
  };
  /** The most played of these moves from `key` (of equal ones the first). */
  const mostPlayed = <M extends { uci: string }>(key: string, moves: M[]) => {
    const { f } = factorsAt(key);
    const share = (m: M) => f.get(m.uci) ?? 0;
    const most = Math.max(...moves.map(share));
    return moves.find((m) => share(m) === most);
  };

  const measure = (steps: LineStep[]) => {
    let reach = 1;
    let known = true;
    for (const s of steps) {
      const x = factorsAt(s.from);
      reach *= x.f.get(s.uci) ?? 0;
      known &&= x.known;
    }
    return { reach, known };
  };

  /** Each line with `met`: how often you meet the position where it leaves the lines before it (1: the first line). */
  const lines: { line: PracticeLine; met: number }[] = [];
  /** `reach` is how often you meet `key` along `path`; `met` is that of the line this path is on so far. */
  const walk = (
    key: string,
    path: LineStep[],
    onPath: Set<string>,
    reach: number,
    met: number,
  ) => {
    const moves = movesAt(rep, key);
    // An end; a position whose moves all transpose elsewhere is covered by the lines through those transpositions.
    if (!moves.length && path.length)
      lines.push({ line: { steps: path, ...measure(path) }, met });
    const { f } = factorsAt(key);
    // The line goes on with the most played move; every other move starts a line of its own.
    const goesOn = mostPlayed(key, moves);
    for (const m of moves) {
      const reachAfter = reach * (f.get(m.uci) ?? 0);
      const metAfter = m === goesOn ? met : reachAfter;
      const step: LineStep = {
        from: key,
        to: m.to,
        uci: m.uci,
        san: m.san,
        comment: m.comment,
      };
      if (isTree(key, m.uci, m.to)) {
        walk(
          m.to,
          [...path, step],
          new Set(onPath).add(m.to),
          reachAfter,
          metAfter,
        );
        continue;
      }
      // Another move order into a position that goes on elsewhere: through the transposition, then the most played
      // moves to an end, further transpositions included, without coming back to a position already in the line.
      const steps = [...path, step];
      const seen = new Set(onPath).add(m.to);
      let at = m.to;
      for (;;) {
        const next = mostPlayed(
          at,
          movesAt(rep, at).filter((x) => !seen.has(x.to)),
        );
        if (!next) break;
        steps.push({
          from: at,
          to: next.to,
          uci: next.uci,
          san: next.san,
          comment: next.comment,
        });
        seen.add(next.to);
        at = next.to;
      }
      lines.push({
        line: { steps, ...measure(steps), via: path.length },
        met: metAfter,
      });
    }
  };
  walk(start, [], new Set([start]), 1, 1);

  // Equally often met lines stay in the order of the tree (the sort is stable).
  return lines.sort((a, b) => b.met - a.met).map((x) => x.line);
}

/** A max-heap of positions by reach; equal ones come out in the order they went in. */
class Heap {
  private items: { r: number; n: number; key: string }[] = [];
  private n = 0;
  push(r: number, key: string) {
    const a = this.items;
    a.push({ r, n: this.n++, key });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  /** The position with the highest reach, taken off the heap. */
  pop(): { key: string; r: number } | undefined {
    const a = this.items;
    const last = a.pop();
    if (!last) return undefined;
    const top = a.length ? a[0] : last;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.before(a[l], a[m])) m = l;
        if (r < a.length && this.before(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return { key: top.key, r: top.r };
  }
  private before(x: { r: number; n: number }, y: { r: number; n: number }) {
    return x.r > y.r || (x.r === y.r && x.n < y.n);
  }
}
