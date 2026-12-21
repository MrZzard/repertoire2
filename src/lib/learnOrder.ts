// Learn new moves: which of a repertoire's new moves come next, and in what batch.
//
// With whole lines off, the moves at the positions you reach most often come first (a position reached by several move
// orders counts by its most frequent one); equally often reached ones keep tree order. A move never comes before the
// new moves on the most frequent move order to its position, even where tree order would put it first.
//
// With whole lines on, a batch follows one line: the next new moves, in line order, of the most often met line that
// still has some (Practice lines' order). It ends where the line ends, so it never holds moves of two lines. New moves
// on no line, if any, come last, in tree order.
import {
  type LineStep,
  positionReach,
  practiceLines,
  type ShareOf,
} from "./practiceLines";
import { edgeId, type Repertoire, ROOT } from "./repertoire";
import type { TrainItem } from "./srs";
import { unlearnedMoves } from "./today";

/** The next new moves to teach, at most `size` (3). Reads nothing but its arguments, so one `shareOf` keeps a session's
 *  order. */
export function learnBatch(
  rep: Repertoire,
  shareOf: ShareOf,
  opts: { wholeLines: boolean; size?: number },
): TrainItem[] {
  const size = opts.size ?? 3;
  const fresh = unlearnedMoves(rep);
  if (opts.wholeLines)
    return (nextLineMoves(rep, shareOf, fresh) ?? fresh).slice(0, size);

  const reach = positionReach(rep, ROOT, shareOf);
  const reachOf = (i: TrainItem) => reach.get(i.from) ?? 0;
  const before = newMovesBefore(rep, shareOf, new Set(fresh.map((i) => i.id)));

  const left = fresh.sort((a, b) => reachOf(b) - reachOf(a));
  const taken = new Set<string>();
  const batch: TrainItem[] = [];
  while (batch.length < size) {
    const next = left.findIndex((i) =>
      before(i.from).every((id) => taken.has(id)),
    );
    if (next < 0) break;
    const [item] = left.splice(next, 1);
    batch.push(item);
    taken.add(item.id);
  }
  return batch;
}

/** The new moves of the most often met line that still has some, in line order; undefined once no line has any. */
function nextLineMoves(
  rep: Repertoire,
  shareOf: ShareOf,
  fresh: TrainItem[],
): TrainItem[] | undefined {
  const byId = new Map(fresh.map((i) => [i.id, i]));
  for (const line of practiceLines(rep, ROOT, shareOf)) {
    const moves = line.steps.flatMap((s) => {
      const item = byId.get(edgeId(s.from, s.uci));
      return item ? [item] : [];
    });
    if (moves.length) return moves;
  }
  return undefined;
}

/** The new moves (by card id) on the most frequent move order to a position. Every step of a practice line except its
 *  transposition is the last move of its position's most frequent move order. */
function newMovesBefore(
  rep: Repertoire,
  shareOf: ShareOf,
  fresh: Set<string>,
): (key: string) => string[] {
  const last = new Map<string, LineStep>();
  for (const line of practiceLines(rep, ROOT, shareOf))
    for (const [i, s] of line.steps.entries())
      if (i !== line.via) last.set(s.to, s);
  return (key) => {
    const ids: string[] = [];
    for (let s = last.get(key); s; s = last.get(s.from)) {
      const id = edgeId(s.from, s.uci);
      if (fresh.has(id)) ids.push(id);
    }
    return ids;
  };
}
