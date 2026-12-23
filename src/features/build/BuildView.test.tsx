// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang, t } from "../../lib/i18n/i18n";
import {
  addLine,
  newRepertoire,
  type Repertoire,
  setNote,
} from "../../lib/repertoire/repertoire";
import { type AppData, EMPTY_DATA, useApp } from "../../lib/storage/store";
import { keyAfter, line } from "../../test/lines";
import { BuildView } from "./BuildView";

// The Build screen's comment and note editors, recorded before their hooks changed. The board, the engine and the
// Lichess database are stand-ins; the store and the rest of the screen are real.
vi.mock("../../ui/Board", async (original) => ({
  ...(await original<typeof import("../../ui/Board")>()),
  Board: () => <div />,
}));
vi.mock("../../lib/util/hooks", async (original) => ({
  ...(await original<typeof import("../../lib/util/hooks")>()),
  useEvaluation: () => null,
}));
vi.mock("../../lib/lichess/lichess", async (original) => ({
  ...(await original<typeof import("../../lib/lichess/lichess")>()),
  fetchExplorer: vi.fn(() => new Promise(() => {})),
  warmCache: vi.fn(() => Promise.resolve(0)),
}));

const profile = {
  id: "p",
  name: "Tester",
  color: "#888",
  ratings: [],
  speeds: [],
  updatedAt: 1,
} as unknown as AppData["profiles"][number];

const moves = ["e4", "e5", "Nf3"];

/** The repertoire of 1.e4 e5 2.Nf3 in the store, open in Build at the position after `ply` moves. */
function open(rep: Repertoire, ply: number) {
  useApp.setState({
    data: {
      ...EMPTY_DATA,
      profiles: [profile],
      repertoires: [rep],
      activeProfileId: "p",
      activeRepId: rep.id,
    },
    line: line(moves),
    ply,
    view: "build",
  });
  render(<BuildView />);
}
const repOf = () =>
  addLine(newRepertoire("p", "Open games", "white"), line(moves));
const toPly = (ply: number) => act(() => useApp.getState().setPly(ply));
const note = () => screen.queryByPlaceholderText(t("bv.notePlaceholder"));

beforeEach(async () => {
  await setLang("en-GB");
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BEHAVIOUR-KEPT: BuildView", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: moving to another move closes the comment editor", () => {
    open(repOf(), 2);
    fireEvent.click(screen.getByRole("button", { name: t("bv.addComment") }));
    expect(
      screen.queryByRole("button", { name: t("bv.addComment") }),
    ).toBeNull();
    toPly(1);
    expect(
      screen.getByRole("button", { name: t("bv.addComment") }),
    ).toBeTruthy();
  });

  it("BEHAVIOUR-KEPT: the note editor follows the position, its note and what you had not saved", () => {
    const rep = setNote(repOf(), keyAfter(["e4"]), "The king's pawn.");
    open(rep, 2);
    fireEvent.click(screen.getByRole("button", { name: t("bv.noteFor") }));
    const typed = note();
    expect(typed).not.toBeNull();
    if (typed) fireEvent.change(typed, { target: { value: "Not saved" } });
    toPly(1);
    expect((note() as HTMLTextAreaElement | null)?.value).toBe(
      "The king's pawn.",
    );
    toPly(3);
    expect(note()).toBeNull();
    expect(screen.getByRole("button", { name: t("bv.noteFor") })).toBeTruthy();
  });
});
