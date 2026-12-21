// Learn new moves: which of a repertoire's new moves come next, and in what batch.
//
// With whole lines off, the moves at the positions you reach most often come first (a position reached by several move
// orders counts by its most frequent one); equally often reached ones keep tree order. A move never comes before the
// new moves on the most frequent move order to its position, even where tree order would put it first.
//
// With whole lines on, a batch follows one line: the next new moves, in line order, of the most often met line that
// still has some (Practice lines' order). It ends where the line ends, so it never holds moves of two lines. New moves
// on no line, if any, come last, in tree order.
//
// A card that goes on from the new move taught just before it (the path to its position goes through where that move
// led) replays only the opponent's last move; any other card, the first of a session included, replays its whole line.
import {
  type LineStep,
  positionReach,
  practiceLines,
  type ShareOf,
} from "./practiceLines";
import { edgeId, findPath, movesAt, type Repertoire, ROOT } from "./repertoire";
import type { TrainItem } from "./srs";
import { unlearnedMoves } from "./today";

/** A new move to teach, with how much of its line the board replays before asking for it. */
export type LearnItem = TrainItem & { replay: "line" | "last" };

/** The next new moves to teach, at most `size` (3). Reads nothing but its arguments, so one `shareOf` keeps a session's
 *  order. `after` is the last new move taught before this batch, none for a session's first. */
export function learnBatch(
  rep: Repertoire,
  shareOf: ShareOf,
  opts: { wholeLines: boolean; size?: number; after?: TrainItem },
): LearnItem[] {
  const items = nextNewMoves(rep, shareOf, opts);
  return items.map((item, n) => {
    const previous = n ? items[n - 1] : opts.after;
    const goesOn = previous && continues(rep, previous, item);
    return { ...item, replay: goesOn ? "last" : "line" };
  });
}

/** Whether the path to `next`'s position (the move order the board shows) goes through the position `previous` led to. */
function continues(
  rep: Repertoire,
  previous: TrainItem,
  next: TrainItem,
): boolean {
  const led = movesAt(rep, previous.from).find(
    (m) => m.uci === previous.uci,
  )?.to;
  return !!findPath(rep, next.from)?.some((s) => s.to === led);
}

/** The next new moves in learning order, at most `size` (3). */
function nextNewMoves(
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
