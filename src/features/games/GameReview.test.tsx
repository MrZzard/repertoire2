// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYSIS_VERSION, type GameAnalysis } from "../../lib/games/analysis";
import { gameLine, type PlayedGame } from "../../lib/games/games";
import type { Board } from "../../ui/Board";
import { GameReview } from "./GameReview";

type BoardProps = Parameters<typeof Board>[0];

// The review's start at the first key moment, recorded before its hook changed. The board is a stand-in that shows
// which position it was given; the stores are real.
const board: { position: string | null } = { position: null };
vi.mock("../../ui/Board", async (original) => ({
  ...(await original<typeof import("../../ui/Board")>()),
  Board: (props: BoardProps) => {
    board.position = props.position;
    return <div />;
  },
}));

vi.mock("./EvalGraph", async (original) => ({
  ...(await original<typeof import("./EvalGraph")>()),
  EvalGraph: () => <div />,
}));

const moves = ["e4", "e5", "Nf3", "Nc6"];
const after = gameLine(moves).map((m) => m.to);
const game: PlayedGame = {
  id: "p1|g1",
  profileId: "p1",
  source: "pgn",
  white: "Me",
  black: "You",
  myColor: "white",
  result: "1-0",
  playedAt: 0,
  moves,
  addedAt: 0,
  updatedAt: 0,
} as PlayedGame;
// A key moment at White's second move (ply 2), the position after 1.e4 e5.
const analysis: GameAnalysis = {
  version: ANALYSIS_VERSION,
  evals: [20, 20, 20, -200, -200],
  best: [null, null, null, null],
  from: "local",
  depth: 10,
  moments: [
    {
      ply: 2,
      kind: "mistake",
      loss: 20,
      best: ["d4"],
      line: ["d4"],
      bestEval: 20,
      playedEval: -200,
    },
  ] as GameAnalysis["moments"],
  analysedAt: 0,
};

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  board.position = null;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BEHAVIOUR-KEPT: GameReview", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: the analysis coming in moves the review to the first key moment", () => {
    const { rerender } = render(<GameReview game={game} />);
    rerender(<GameReview game={{ ...game, analysis }} />);
    expect(board.position).toBe(after[1]);
  });

  it("BEHAVIOUR-KEPT: the analysis coming in after you moved keeps your position", () => {
    const { rerender } = render(<GameReview game={game} />);
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    });
    expect(board.position).toBe(after[0]);
    rerender(<GameReview game={{ ...game, analysis }} />);
    expect(board.position).toBe(after[0]);
  });
});
