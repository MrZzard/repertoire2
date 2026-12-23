// Learn new moves: which of a repertoire's new moves come next.
//
// With whole lines on, a full line at a time (nextLine): the first of Practice lines' order, the most played first,
// that still has new moves, from the start position to its end (or the training depth).
//
// With whole lines off, a batch of single cards (learnBatch): the moves at the positions you reach most often come first (a position reached by several move
// orders counts by its most frequent one); equally often reached ones keep tree order. A move never comes before the
// new moves on the most frequent move order to its position, even where tree order would put it first.
//
// A card that goes on from the new move taught just before it (the path to its position goes through where that move
// led) replays only the opponent's last move; any other card, the first of a session included, replays its whole line.

import {
  lastMoves,
  positionReach,
  practiceLines,
  type ShareOf,
} from "../../lib/repertoire/practiceLines";
import {
  edgeId,
  findPath,
  inTrainDepth,
  isMine,
  movesAt,
  type Repertoire,
  ROOT,
} from "../../lib/repertoire/repertoire";
import type { TrainItem } from "../../lib/training/srs";
import { unlearnedMoves } from "../../lib/training/today";
import type { PlannedMove } from "./linePlan";

/** A new move to teach, with how much of its line the board replays before asking for it. */
export type LearnItem = TrainItem & { replay: "line" | "last" };

/** A line to play from the start position to its end, and the new moves to teach in it. */
export interface LearnLine {
  moves: PlannedMove[];
  items: TrainItem[];
}

/** The most played line that still has new moves; undefined once none has. */
export function nextLine(
  rep: Repertoire,
  shareOf: ShareOf,
): LearnLine | undefined {
  const fresh = new Map(unlearnedMoves(rep).map((i) => [i.id, i]));
  if (!fresh.size) return undefined;
  const inDepth = inTrainDepth(rep);
  for (const { steps } of practiceLines(rep, ROOT, shareOf)) {
    const line = steps.map(({ from, to, uci, san }) => ({
      from,
      to,
      uci,
      san,
      mine: isMine(rep, from),
      id: edgeId(from, uci),
    }));
    const items = line.flatMap((m) => fresh.get(m.id) ?? []);
    if (!items.length) continue;
    // It ends with your move: a reply you have no answer to, or none within the training depth, is left out.
    let end = line.length;
    while (!(line[end - 1].mine && inDepth(line[end - 1].from))) end--;
    return { moves: line.slice(0, end), items };
  }
  return undefined;
}

/** The next new moves to teach as single cards, at most `size` (3). Reads nothing but its arguments, so one `shareOf`
 *  keeps a session's order. `after` is the last new move taught before this batch, none for a session's first. */
export function learnBatch(
  rep: Repertoire,
  shareOf: ShareOf,
  opts: { size?: number; after?: TrainItem } = {},
): LearnItem[] {
  const items = nextNewMoves(rep, shareOf, opts.size ?? 3);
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

/** The next new moves in learning order, at most `size`. */
function nextNewMoves(
  rep: Repertoire,
  shareOf: ShareOf,
  size: number,
): TrainItem[] {
  const fresh = unlearnedMoves(rep);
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

/** The new moves (by card id) on the most frequent move order to a position. */
function newMovesBefore(
  rep: Repertoire,
  shareOf: ShareOf,
  fresh: Set<string>,
): (key: string) => string[] {
  const last = lastMoves(rep, ROOT, shareOf);
  return (key) => {
    const ids: string[] = [];
    for (let s = last.get(key); s; s = last.get(s.from)) {
      const id = edgeId(s.from, s.uci);
      if (fresh.has(id)) ids.push(id);
    }
    return ids;
  };
}
