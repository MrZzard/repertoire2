// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Evaluation } from "../../lib/engine/evaluate";
import { EnginePanel } from "./EnginePanel";

afterEach(cleanup);

const at = (best: string[]): Evaluation => ({
  source: "local",
  depth: 12,
  lines: [
    { rank: 1, cp: 30, uci: best, san: best },
    { rank: 2, cp: 10, uci: ["d2d4"], san: ["d4"] },
  ],
});

const panel = (evaluation: Evaluation) => (
  <EnginePanel
    evaluation={evaluation}
    enabled
    onToggle={() => {}}
    onPlay={() => {}}
    onHover={() => {}}
    startPly={0}
  />
);

describe("engine panel", () => {
  it("STABLE-KEYS: a focused line keeps focus when the engine updates its moves", () => {
    const { rerender } = render(panel(at(["e2e4"])));
    const best = screen.getAllByRole("button")[0];
    best.focus();
    rerender(panel(at(["g1f3", "g8f6"])));
    expect(document.activeElement).toBe(best);
    expect(best.textContent).toContain("g1f3");
  });
});
