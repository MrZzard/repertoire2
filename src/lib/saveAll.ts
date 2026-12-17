import { flushGames } from './gamesStore';
import { flushLocal, useSaveState } from './store';

/**
 * Writes every pending change, app data and games, right now. Resolves `false` when something is still only in
 * memory, so the caller must not do anything that would lose it, such as reloading the page (#38, #40).
 */
export async function saveAll(): Promise<boolean> {
  const [, gamesSaved] = await Promise.all([flushLocal(), flushGames()]);
  return gamesSaved && useSaveState.getState().status !== 'error';
}
