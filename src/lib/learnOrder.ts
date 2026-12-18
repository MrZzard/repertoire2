// Learn new moves: which of a repertoire's new moves come next, and in what batch.
//
// With whole lines off, the moves at the positions you reach most often come first (a position reached by several move
// orders counts by its most frequent one); equally often reached ones keep tree order. A move never comes before the
// new moves on the most frequent move order to its position, even where tree order would put it first.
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
 *  order. With `wholeLines` it keeps tree order (#16 gives it its own). */
export function learnBatch(
  rep: Repertoire,
  shareOf: ShareOf,
  opts: { wholeLines: boolean; size?: number },
): TrainItem[] {
  const size = opts.size ?? 3;
  const fresh = unlearnedMoves(rep);
  if (opts.wholeLines) return fresh.slice(0, size);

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
