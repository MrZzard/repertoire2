import type { KeyMoment } from "../../lib/games/analysis";
import type { PlayedGame } from "../../lib/games/games";

/** A moment of a game that could become a training card. */
export interface Suggestion {
  game: PlayedGame;
  moment: KeyMoment;
  /** The position already has a card. */
  carded: boolean;
}
