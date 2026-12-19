// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EndgamesView } from "./EndgamesView";

// The Endgames screen's scroll to the top, recorded before its hook changed. The sessions are stand-ins; the
// curriculum, the progress and the store are real.
vi.mock("./EndgameDrill", async (original) => ({
  ...(await original<typeof import("./EndgameDrill")>()),
  DrillSession: ({ onExit }: { onExit: () => void }) => (
    <button type="button" onClick={onExit}>
      Leave the drills
    </button>
  ),
}));
vi.mock("./EndgamePuzzles", () => ({
  PuzzleSession: ({ onExit }: { onExit: () => void }) => (
    <button type="button" onClick={onExit}>
      Leave the puzzles
    </button>
  ),
}));

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const scrolled = () => vi.mocked(window.scrollTo).mock.calls.length;

describe("BEHAVIOUR-KEPT: EndgamesView", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: the screen opens at the top", () => {
    render(<EndgamesView />);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("BEHAVIOUR-KEPT: starting drills and going back scroll to the top", () => {
    const { container } = render(<EndgamesView />);
    vi.mocked(window.scrollTo).mockClear();
    const next = container.querySelector<HTMLButtonElement>(".btn.wraps");
    expect(next).not.toBeNull();
    if (next) fireEvent.click(next);
    expect(scrolled()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Leave the drills" }));
    expect(scrolled()).toBe(2);
    expect(screen.getAllByRole("button", { name: "5" }).length).toBeGreaterThan(
      0,
    );
  });

  it("BEHAVIOUR-KEPT: starting puzzles and going back scroll to the top", () => {
    render(<EndgamesView />);
    vi.mocked(window.scrollTo).mockClear();
    fireEvent.click(screen.getAllByRole("button", { name: "5" })[0]);
    expect(scrolled()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Leave the puzzles" }));
    expect(scrolled()).toBe(2);
  });
});
