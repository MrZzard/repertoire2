// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../../lib/i18n/i18n";
import type { TPuzzle } from "../../lib/skills/tactics/lichess";
import { type RunSpec, SetRunner } from "./SetRunner";

// The set runner's loading, recorded before its hook changed. The puzzle board is a stand-in.
vi.mock("./PuzzleRun", () => ({
  PuzzleRun: ({ puzzles }: { puzzles: TPuzzle[] }) => (
    <div>{`Playing ${puzzles.length} puzzles`}</div>
  ),
}));

afterEach(cleanup);

describe("BEHAVIOUR-KEPT: SetRunner", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: Try again after an error builds the set again", async () => {
    const build = vi
      .fn<() => Promise<TPuzzle[]>>()
      .mockRejectedValueOnce(new Error("Lichess is down"))
      .mockResolvedValue([{ id: "a" } as TPuzzle]);
    const spec = { title: "Forks", build } as RunSpec;
    render(<SetRunner spec={spec} onExit={() => {}} />);
    expect(await screen.findByText("Lichess is down")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t("pv.tryAgain") }));
    expect(await screen.findByText("Playing 1 puzzles")).toBeTruthy();
    expect(build).toHaveBeenCalledTimes(2);
  });
});
