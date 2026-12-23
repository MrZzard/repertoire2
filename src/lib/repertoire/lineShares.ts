// How often an opponent's reply is played: for each position, from the first source that knows it, the Lichess counts
// on this device, then your own games. Where neither does, `practiceLines` gives each prepared reply an equal share.
import { keyToFen } from "../chess/chess";
import type { PlayedGame } from "../games/games";
import {
  type ExplorerResult,
  explorerCacheKey,
  peekCache,
  totalGames,
  warmCache,
} from "../lichess/lichess";
import type { ShareOf } from "./practiceLines";
import { type ReplyCounts, replyCounts } from "./practiceReply";
import {
  isMine,
  movesAt,
  type Repertoire,
  ROOT,
  reachable,
} from "./repertoire";

/** The reply's share of the position's games in the Lichess counts: 0 when they don't list it, `undefined` when there
 *  are no counts or they have no games at the position. */
export function lichessShare(
  result: ExplorerResult | undefined,
  san: string,
): number | undefined {
  const total = result ? totalGames(result) : 0;
  if (!result || !total) return undefined;
  const m = result.moves.find((x) => x.san === san);
  return m ? totalGames(m) / total : 0;
}

/** The reply's share of the position's games in your own games, `undefined` when you never met the position. */
function ownShare(
  at: Map<string, number> | undefined,
  san: string,
): number | undefined {
  const played = at ? [...at.values()].reduce((a, b) => a + b, 0) : 0;
  return at && played ? (at.get(san) ?? 0) / played : undefined;
}

export function composeShareOf(
  peek: (key: string) => ExplorerResult | undefined,
  own: ReplyCounts,
): ShareOf {
  return (key, san) =>
    lichessShare(peek(key), san) ?? ownShare(own.get(key), san);
}

/** The shares of the repertoire's prepared replies, from what this device has cached of the Lichess database for the
 *  profile's ratings and speeds (it never asks Lichess) and from your games. They are taken as they are when it
 *  loads: counts that arrive later change nothing in them. */
export async function loadShareOf(
  rep: Repertoire,
  filters: { ratings: number[]; speeds: string[] },
  games: readonly PlayedGame[],
): Promise<ShareOf> {
  const cacheKey = (key: string) =>
    explorerCacheKey({ db: "lichess", fen: keyToFen(key), ...filters });
  const theirs = [...reachable(rep.positions, ROOT)].filter(
    (key) => !isMine(rep, key),
  );
  await warmCache(theirs.map(cacheKey)).catch(() => 0);
  const shareOf = composeShareOf(
    (key) => peekCache<ExplorerResult>(cacheKey(key)),
    replyCounts(games, rep.side),
  );
  const frozen = new Map(
    theirs.flatMap((key) =>
      movesAt(rep, key).map(
        (m) => [`${key}|${m.san}`, shareOf(key, m.san)] as const,
      ),
    ),
  );
  return (key, san) => frozen.get(`${key}|${san}`);
}
