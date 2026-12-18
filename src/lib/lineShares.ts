// How often an opponent's reply is played: for each position, from the first source that knows it, the Lichess counts
// on this device, then your own games. Where neither does, `practiceLines` gives each prepared reply an equal share.
import { keyToFen } from './chess';
import type { PlayedGame } from './games';
import { explorerCacheKey, peekCache, totalGames, warmCache, type ExplorerResult } from './lichess';
import type { ShareOf } from './practiceLines';
import { replyCounts, type ReplyCounts } from './practiceReply';
import { isMine, reachable, ROOT, type Repertoire } from './repertoire';

/** The reply's share of the position's games in the Lichess counts: 0 when they don't list it, `undefined` when they
 *  have no games at the position. */
function lichessShare(result: ExplorerResult | undefined, san: string): number | undefined {
  const total = result ? totalGames(result) : 0;
  if (!result || !total) return undefined;
  const m = result.moves.find((x) => x.san === san);
  return m ? totalGames(m) / total : 0;
}

/** The reply's share of the position's games in your own games, `undefined` when you never met the position. */
function ownShare(at: Map<string, number> | undefined, san: string): number | undefined {
  const played = at ? [...at.values()].reduce((a, b) => a + b, 0) : 0;
  return at && played ? (at.get(san) ?? 0) / played : undefined;
}

export function composeShareOf(peek: (key: string) => ExplorerResult | undefined, own: ReplyCounts): ShareOf {
  return (key, san) => lichessShare(peek(key), san) ?? ownShare(own.get(key), san);
}

/** The shares for a repertoire, from what this device has cached of the Lichess database for the profile's ratings and
 *  speeds (it never asks Lichess) and from your games. */
export async function loadShareOf(rep: Repertoire, filters: { ratings: number[]; speeds: string[] }, games: readonly PlayedGame[]): Promise<ShareOf> {
  const cacheKey = (key: string) => explorerCacheKey({ db: 'lichess', fen: keyToFen(key), ...filters });
  const theirs = [...reachable(rep.positions, ROOT)].filter((key) => !isMine(rep, key));
  await warmCache(theirs.map(cacheKey)).catch(() => 0);
  return composeShareOf((key) => peekCache<ExplorerResult>(cacheKey(key)), replyCounts(games, rep.side));
}
