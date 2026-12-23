// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { START_KEY } from "../lib/chess/chess";
import { Board, type Shape } from "./Board";

// A stand-in for chessground that keeps what a real one shows: setting a position (fen) wipes the drawings, as
// chessground does.
const cg = vi.hoisted(() => {
  const shown = { shapes: [] as unknown[] };
  const api = {
    set: (config: { fen?: string }) => {
      if (config.fen) shown.shapes = [];
    },
    setShapes: (shapes: unknown[]) => {
      shown.shapes = shapes;
    },
    setAutoShapes: () => {},
    destroy: () => {},
    state: { dom: { bounds: { clear: () => {} } } },
  };
  return { shown, api };
});
vi.mock("@lichess-org/chessground", () => ({ Chessground: () => cg.api }));

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -";
const arrow: Shape = { orig: "e2", dest: "e4", brush: "green" };

let set: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  cg.shown.shapes = [];
  set = vi.spyOn(cg.api, "set");
  vi.spyOn(window, "scrollBy").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BEHAVIOUR-KEPT: Board", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: a new last move with the same squares does not set the board up again", () => {
    const { rerender } = render(
      <Board
        position={AFTER_E4}
        orientation="white"
        movable="both"
        lastMove={["e2", "e4"]}
      />,
    );
    set.mockClear();
    rerender(
      <Board
        position={AFTER_E4}
        orientation="white"
        movable="both"
        lastMove={["e2", "e4"]}
      />,
    );
    expect(set).not.toHaveBeenCalled();
    rerender(
      <Board
        position={AFTER_E4}
        orientation="white"
        movable="both"
        lastMove={["e2", "e3"]}
      />,
    );
    expect(set).toHaveBeenCalledTimes(1);
  });

  it("BEHAVIOUR-KEPT: the position's drawings are shown again after the position changes", () => {
    const drawn = [arrow];
    const { rerender } = render(
      <Board
        position={START_KEY}
        orientation="white"
        movable={null}
        drawn={drawn}
      />,
    );
    rerender(
      <Board
        position={AFTER_E4}
        orientation="white"
        movable={null}
        drawn={drawn}
      />,
    );
    expect(cg.shown.shapes).toEqual([arrow]);
  });

  it("BOARD-FLIP-KEEPS-DRAWINGS: turning the board keeps the position's drawings", () => {
    const drawn = [arrow];
    const { rerender } = render(
      <Board
        position={START_KEY}
        orientation="white"
        movable={null}
        drawn={drawn}
      />,
    );
    rerender(
      <Board
        position={START_KEY}
        orientation="black"
        movable={null}
        drawn={drawn}
      />,
    );
    expect(cg.shown.shapes).toEqual([arrow]);
  });

  it("BEHAVIOUR-KEPT: new drawings for the same position are shown", () => {
    const { rerender } = render(
      <Board position={START_KEY} orientation="white" movable={null} />,
    );
    rerender(
      <Board
        position={START_KEY}
        orientation="white"
        movable={null}
        drawn={[arrow]}
      />,
    );
    expect(cg.shown.shapes).toEqual([arrow]);
  });
});
