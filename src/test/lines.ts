import {
  lineFromSans,
  type PlayedMove,
  playSan,
  START_KEY,
} from "../lib/chess/chess";
import { defined } from "./defined";

// Fixture builders for tests: lines and moves given in SAN, which fail the test naming the move that was not legal.

/** The moves of a line, played from `from`. */
export const line = (sans: readonly string[], from = START_KEY): PlayedMove[] =>
  defined(lineFromSans(sans, from), `the line ${sans.join(" ")} to be legal`);

/** The last move of a line that has at least one move. */
export const lastMove = (
  sans: readonly string[],
  from = START_KEY,
): PlayedMove =>
  defined(line(sans, from).at(-1), `a move in the line ${sans.join(" ")}`);

/** The position after a line; `from` itself after an empty one. */
export const keyAfter = (sans: readonly string[], from = START_KEY): string =>
  line(sans, from).at(-1)?.to ?? from;

/** One move from the position `key`. */
export const move = (key: string, san: string): PlayedMove =>
  defined(playSan(key, san), `${san} to be legal`);
