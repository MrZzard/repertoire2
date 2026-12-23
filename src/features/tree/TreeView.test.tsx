// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../lib/i18n/i18n";
import type { ExplorerResult } from "../../lib/lichess/lichess";
import { addLine, newRepertoire } from "../../lib/repertoire/repertoire";
import { type AppData, EMPTY_DATA, useApp } from "../../lib/storage/store";
import { line } from "../../test/lines";
import { TreeView } from "./TreeView";

// The Tree screen's zoom and gaps, recorded before their hooks changed. The board and the Lichess database are
// stand-ins; the store and the rest of the screen are real.
const lichess = vi.hoisted(() => ({ warmed: false }));
const stats: ExplorerResult = {
  white: 50,
  draws: 0,
  black: 50,
  moves: [
    { uci: "e7e5", san: "e5", white: 30, draws: 0, black: 30 },
    { uci: "c7c5", san: "c5", white: 20, draws: 0, black: 20 },
  ],
};
vi.mock("../../ui/Board", async (original) => ({
  ...(await original<typeof import("../../ui/Board")>()),
  Board: () => <div />,
}));
vi.mock("../../lib/lichess/lichess", async (original) => ({
  ...(await original<typeof import("../../lib/lichess/lichess")>()),
  peekCache: () => (lichess.warmed ? stats : undefined),
  warmCache: vi.fn(async () => {
    lichess.warmed = true;
    return 1;
  }),
}));

const profile = {
  id: "p",
  name: "Tester",
  color: "#888",
  ratings: [],
  speeds: [],
  updatedAt: 1,
} as unknown as AppData["profiles"][number];

/** The repertoire of 1.e4 e5 2.Nf3 in the store, open in Tree. */
function open() {
  const rep = addLine(
    newRepertoire("p", "Open games", "white"),
    line(["e4", "e5", "Nf3"]),
  );
  useApp.setState({
    data: {
      ...EMPTY_DATA,
      profiles: [profile],
      repertoires: [rep],
      activeProfileId: "p",
      activeRepId: rep.id,
    },
    view: "tree",
  });
  return render(<TreeView />);
}

beforeEach(async () => {
  await setLang("en-GB");
  localStorage.clear();
  lichess.warmed = false;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BEHAVIOUR-KEPT: TreeView", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: ctrl + wheel zooms, a plain wheel does not", async () => {
    const { container, findByText } = open();
    await findByText("100%");
    const scroller = container.querySelector(".tree-scroll");
    expect(scroller).not.toBeNull();
    if (!scroller) return;
    fireEvent.wheel(scroller, { deltaY: -100 });
    expect(await findByText("100%")).toBeTruthy();
    fireEvent.wheel(scroller, { deltaY: -100, ctrlKey: true });
    expect(await findByText("122%")).toBeTruthy();
  });

  it("BEHAVIOUR-KEPT: gaps appear once the explorer cache is warmed", async () => {
    const { container } = open();
    await act(async () => {});
    expect(lichess.warmed).toBe(true);
    expect(container.querySelectorAll(".gap-node").length).toBe(1);
    expect(container.querySelector(".gap-node")?.textContent).toContain("c5");
  });
});
