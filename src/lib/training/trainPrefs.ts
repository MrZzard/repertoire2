/** How a player trains, synced with their other devices (saved in their profile, read by today.ts). */
export interface TrainPrefs {
  /** New moves per session: from older data, now the starting point of each repertoire's own number. */
  newMoves: number;
  /** New mistake cards per session. */
  newMistakes: number;
  /** Your mistake cards are part of today's session (off: only your repertoires). */
  withMistakes: boolean;
  /** Review in whole lines instead of single cards: from older data, now each repertoire's starting point. */
  wholeLines: boolean;
}
