// While the player is logged in to Lichess, the counts of every position where the opponent moves fill in on their own,
// in the background, for the ratings and speeds of the profile each repertoire belongs to.
import { keyToFen } from "../chess/chess";
import {
  isMine,
  movesAt,
  type Repertoire,
  ROOT,
  reachable,
} from "../repertoire/repertoire";
import { useApp } from "../storage/store";
import {
  AuthRequiredError,
  type ExplorerQuery,
  explorerCacheKey,
  fetchExplorer,
  getToken,
  onTokenChange,
  peekCache,
  warmCache,
} from "./lichess";
import { ExplorerUnavailableError } from "./requestPacing";

/** The positions where the opponent is to move and the repertoire prepares at least one reply, whatever its training
 *  depth: a position with no reply has nothing for the counts to rank. */
const opponentPositions = (rep: Repertoire) =>
  [...reachable(rep.positions, ROOT)].filter(
    (key) => !isMine(rep, key) && movesAt(rep, key).length > 0,
  );

/** The lookups the fill still has to make. */
export function missingKeys(
  reps: Repertoire[],
  filters: { ratings: number[]; speeds: string[] },
  has: (key: string) => boolean,
): ExplorerQuery[] {
  const queries = new Map<string, ExplorerQuery>();
  for (const rep of reps)
    for (const key of opponentPositions(rep)) {
      const q: ExplorerQuery = {
        db: "lichess",
        fen: keyToFen(key),
        ...filters,
      };
      const cacheKey = explorerCacheKey(q);
      if (!has(cacheKey)) queries.set(cacheKey, q);
    }
  return [...queries.values()];
}

/** Looks up each query in turn while the player is logged in: the token is read before every lookup, so a logout stops
 *  the run. 'gave-up' when Lichess is unavailable. */
export async function runFill(deps: {
  explore: (q: ExplorerQuery) => Promise<unknown>;
  token: () => string | null;
  queries: ExplorerQuery[];
}): Promise<"done" | "no-token" | "gave-up"> {
  for (const q of deps.queries) {
    if (!deps.token()) return "no-token";
    try {
      await deps.explore(q);
    } catch (e) {
      if (e instanceof ExplorerUnavailableError) return "gave-up";
      if (e instanceof AuthRequiredError) return "no-token";
      // Any other failure is this position's alone: the others still fill in.
    }
  }
  return "done";
}

/** Runs runOnce, or, while one runs, has it run once more when it ends, however many triggers came. Once a run gave
 *  up, no trigger runs it again. */
export function serialFill(
  runOnce: () => ReturnType<typeof runFill>,
): () => Promise<void> {
  let running = false;
  let rerun = false;
  let gaveUp = false;
  return async () => {
    if (gaveUp) return;
    if (running) {
      rerun = true;
      return;
    }
    running = true;
    try {
      do {
        rerun = false;
        if ((await runOnce()) === "gave-up") gaveUp = true;
      } while (rerun && !gaveUp);
    } finally {
      running = false;
    }
  };
}

const DEBOUNCE = 2000;

/** The lookups for the repertoires as they are now: each profile's repertoires with that profile's ratings and speeds,
 *  the active profile's first, since its counts are the ones on screen. */
function wantedQueries(): ExplorerQuery[] {
  const { data } = useApp.getState();
  const active = data.activeProfileId;
  const profiles = [...data.profiles].sort(
    (a, b) => Number(b.id === active) - Number(a.id === active),
  );
  const queries = new Map<string, ExplorerQuery>();
  for (const p of profiles) {
    const reps = data.repertoires.filter((r) => r.profileId === p.id);
    const filters = { ratings: p.ratings, speeds: p.speeds };
    for (const q of missingKeys(reps, filters, () => false))
      queries.set(explorerCacheKey(q), q);
  }
  return [...queries.values()];
}

/** One run over the repertoires as they are now. */
async function fillOnce(): ReturnType<typeof runFill> {
  if (!getToken()) return "no-token";
  // Counts stored on the device from an earlier session are loaded first, so they are not asked for again.
  const wanted = wantedQueries();
  await warmCache(wanted.map(explorerCacheKey)).catch(() => 0);
  return runFill({
    explore: (q) => fetchExplorer(q, "background"),
    token: getToken,
    queries: wanted.filter((q) => peekCache(explorerCacheKey(q)) === undefined),
  });
}

/** Fills in the counts in the background: at start, 2 s after the repertoires last changed, and on a login or logout.
 *  One fill for the app: once Lichess was unavailable, nothing is looked up again until the app next opens. */
export function initExplorerFill(): void {
  const fill = serialFill(fillOnce);
  void fill();
  let timer: ReturnType<typeof setTimeout> | undefined;
  useApp.subscribe((s, prev) => {
    if (s.data.repertoires === prev.data.repertoires) return;
    clearTimeout(timer);
    timer = setTimeout(() => void fill(), DEBOUNCE);
  });
  onTokenChange(() => void fill());
}
