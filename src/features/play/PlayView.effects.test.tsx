// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { START_KEY } from "../../lib/chess/chess";
import { playSound } from "../../lib/device/sound";
import { engine } from "../../lib/engine/engine";
import { evaluate } from "../../lib/engine/evaluate";
import { loadMaia, useMaia } from "../../lib/engine/maia";
import { flushGames, useGames } from "../../lib/games/gamesStore";
import { setLang } from "../../lib/i18n/i18n";
import { addLine, newRepertoire } from "../../lib/repertoire/repertoire";
import { type AppData, EMPTY_DATA, useApp } from "../../lib/storage/store";
import { syncCards } from "../../lib/training/srs";
import { line, move } from "../../test/lines";
import type { Board } from "../../ui/Board";
import { chooseOpponentMove } from "./opponent";
import { PlayView } from "./PlayView";

type BoardProps = Parameters<typeof Board>[0];

// The Play screen's effects, run in a DOM (#54): when each runs and what it does, recorded before its hook changed.
// Maia, the sounds and the board's chessground are stand-ins; the stores and the rest of the screen are real.

const board: { props: BoardProps | null } = { props: null };
vi.mock("../../ui/Board", async (original) => ({
  ...(await original<typeof import("../../ui/Board")>()),
  Board: (props: BoardProps) => {
    board.props = props;
    return <div data-testid="board" data-shapes={props.shapes?.length ?? 0} />;
  },
}));
vi.mock("../games/GameReview", () => ({
  GameReview: () => <div>Game review</div>,
}));
vi.mock("./opponent", async (original) => ({
  ...(await original<typeof import("./opponent")>()),
  chooseOpponentMove: vi.fn(),
}));
vi.mock("../../lib/device/sound", async (original) => ({
  ...(await original<typeof import("../../lib/device/sound")>()),
  playSound: vi.fn(),
  playMoveSound: vi.fn(),
}));
vi.mock("../../lib/engine/maia", async (original) => ({
  ...(await original<typeof import("../../lib/engine/maia")>()),
  loadMaia: vi.fn(() => Promise.resolve()),
  isMaiaDownloaded: vi.fn(() => Promise.resolve(true)),
}));
vi.mock("../../lib/engine/evaluate", () => ({
  evaluate: vi.fn(() => new Promise(() => {})),
}));
vi.mock("../../lib/games/gamesStore", async (original) => ({
  ...(await original<typeof import("../../lib/games/gamesStore")>()),
  flushGames: vi.fn(() => Promise.resolve(true)),
}));

const profile = {
  id: "p",
  name: "Tester",
  color: "#888",
  ratings: [],
  speeds: [],
  updatedAt: 1,
} as unknown as AppData["profiles"][number];
const whiteRep = syncCards(
  addLine(
    newRepertoire("p", "Open games", "white"),
    line(["e4", "e5", "Nf3", "Nc6"]),
  ),
);

const PREFS = "repertoire2-play-prefs";
const casual = {
  tc: { minutes: 0, increment: 0 },
  rated: false,
  coach: true,
  hints: true,
  colours: false,
};

/** Maia answers each position with the next of these moves. */
function maiaPlays(...sans: string[]) {
  const replies = [...sans];
  (chooseOpponentMove as Mock).mockImplementation(
    async (_reps: unknown, key: string) => {
      const san = replies.shift();
      return san ? { move: move(key, san), source: "maia" } : null;
    },
  );
}

/** Opens the Play screen with these setup choices and starts a game. */
async function startGame(prefs: object = casual) {
  localStorage.setItem(PREFS, JSON.stringify(prefs));
  render(<PlayView />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
  });
}

/** Your move on the board, from one square to another. */
const youPlay = (from: string, to: string) =>
  act(() => {
    board.props?.onMove?.(from, to);
  });

const sounds = () => (playSound as Mock).mock.calls.map((c) => c[0]);

/** Time passes: Maia waits 350 to 1050 ms before replying. */
const advance = (ms = 1100) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const CURRENT = "repertoire2-play-current";
const blitz = { minutes: 3, increment: 2 };
const rated = { ...casual, tc: blitz, rated: true };

/** A rated game in progress kept on the device, as the Play screen writes it. */
function keepRatedGame(
  sans: string[],
  clock: { white: number; black: number; running: string | null },
  savedAgo = 5000,
) {
  const savedAt = Date.now() - savedAgo;
  localStorage.setItem(
    CURRENT,
    JSON.stringify({
      profileId: "p",
      startedAt: savedAt - 60_000,
      config: {
        start: [],
        color: "white",
        settings: { level: 1500, mode: "realistic" },
        coach: true,
        tc: blitz,
        rated: true,
      },
      moves: line(sans),
      sources: sans.map((_, i) => (i % 2 ? "maia" : "you")),
      moveClocks: sans.map(() => 180),
      clock: { ...clock, since: savedAt },
      savedAt,
    }),
  );
}

const games = () => useGames.getState().data.games;
const moveList = () => document.querySelector(".move-list")?.textContent ?? "";
const clockLabels = () =>
  Array.from(document.querySelectorAll("[aria-label]"), (e) =>
    e.getAttribute("aria-label"),
  ).filter((l) => /\d:\d\d/.test(l ?? ""));

beforeEach(async () => {
  await setLang("en-GB");
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "Date",
    ],
  });
  localStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.spyOn(engine, "terminate").mockImplementation(() => {});
  maiaPlays();
  useMaia.setState({ status: "ready" });
  useApp.setState({
    data: {
      ...EMPTY_DATA,
      profiles: [profile],
      repertoires: [whiteRep],
      activeProfileId: "p",
      activeRepId: whiteRep.id,
    },
    playStart: [],
    playSetup: null,
    openGameId: null,
  });
  useGames.setState((s) => ({ data: { ...s.data, games: [] } }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("DOM-SETUP: a component renders in a DOM, with its effects", {
  tags: ["acceptance"],
}, () => {
  it("DOM-SETUP: a Play game started in jsdom runs its start effect", async () => {
    expect(typeof document).toBe("object");
    await startGame();
    expect(screen.getByTestId("board")).toBeTruthy();
    expect(sounds()).toContain("GenericNotify");
  });
});

describe("PLAY-TESTS: the Play screen's effects", {
  tags: ["acceptance"],
}, () => {
  it("PLAY-TESTS: a game starts with its sound and brings the board into view, once", async () => {
    await startGame();
    expect(sounds()).toEqual(["GenericNotify"]);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    await youPlay("e2", "e4");
    expect(sounds()).toEqual(["GenericNotify"]);
  });

  it("PLAY-TESTS: a resumed game says so, with the time your clock ran while you were away", async () => {
    keepRatedGame(
      ["e4", "e5"],
      { white: 170_000, black: 175_000, running: "white" },
      5000,
    );
    await act(async () => {
      render(<PlayView />);
    });
    expect(screen.getByText(/Game resumed\./)).toBeTruthy();
    expect(screen.getByText(/Your clock ran while you were away/)).toBeTruthy();
  });

  it("PLAY-TESTS: a resumed game whose flag fell while you were away, on the opponent's move, ends at once", async () => {
    maiaPlays("e5");
    keepRatedGame(["e4"], { white: 0, black: 175_000, running: "black" });
    await act(async () => {
      render(<PlayView />);
    });
    expect(screen.getByText("Black wins on time")).toBeTruthy();
    expect(screen.queryByText(/Game resumed\./)).toBeNull();
    await advance();
    expect(moveList()).not.toContain("e5");
  });

  it("PLAY-TESTS: after your move the opponent replies once, after a moment", async () => {
    maiaPlays("e5");
    await startGame();
    await youPlay("e2", "e4");
    expect(moveList()).not.toContain("e5");
    await advance();
    expect(moveList()).toContain("e5");
    await advance();
    expect(chooseOpponentMove).toHaveBeenCalledTimes(1);
  });

  it("PLAY-TESTS: from a chosen position the opponent's first move is the one chosen in the setup", async () => {
    useApp.setState({ playStart: line(["e4"]) });
    await startGame();
    await advance();
    expect(moveList()).toContain("e5");
    expect(chooseOpponentMove).not.toHaveBeenCalled();
  });

  it("PLAY-TESTS: when Maia fails, Try again asks her again", async () => {
    (chooseOpponentMove as Mock)
      .mockRejectedValueOnce(new Error("Maia failed"))
      .mockImplementationOnce(async (_r: unknown, key: string) => ({
        move: move(key, "e5"),
        source: "maia",
      }));
    await startGame();
    await youPlay("e2", "e4");
    await advance();
    expect(screen.getByText("Maia failed")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    });
    await advance();
    expect(chooseOpponentMove).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Maia failed")).toBeNull();
    expect(moveList()).toContain("e5");
  });

  it("PLAY-TESTS: a takeback clears Maia's error, and she is asked again after your next move", async () => {
    (chooseOpponentMove as Mock)
      .mockRejectedValueOnce(new Error("Maia failed"))
      .mockImplementationOnce(async (_r: unknown, key: string) => ({
        move: move(key, "e5"),
        source: "maia",
      }));
    await startGame();
    await youPlay("e2", "e4");
    await advance();
    expect(screen.getByText("Maia failed")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Take back/ }));
    });
    expect(screen.queryByText("Maia failed")).toBeNull();
    await advance();
    expect(chooseOpponentMove).toHaveBeenCalledTimes(1);
    await youPlay("e2", "e4");
    await advance();
    expect(chooseOpponentMove).toHaveBeenCalledTimes(2);
    expect(moveList()).toContain("e5");
  });

  it("PLAY-TESTS: a checkmate ends the game with its result and sound, and saves it in your history", async () => {
    maiaPlays("e5", "Qh4#");
    await startGame();
    await youPlay("f2", "f3");
    await advance();
    await youPlay("g2", "g4");
    await advance();
    expect(screen.getByText("Black wins by checkmate")).toBeTruthy();
    expect(sounds().filter((s) => s === "Defeat")).toHaveLength(1);
    expect(games()).toHaveLength(1);
    expect(games()[0]).toMatchObject({
      result: "0-1",
      termination: "Checkmate",
    });
    expect(chooseOpponentMove).toHaveBeenCalledTimes(2);
  });

  it("PLAY-TESTS: the clocks tick once both sides have moved, and warn once on low time", async () => {
    maiaPlays("e5");
    await startGame({ ...casual, tc: { minutes: 1, increment: 0 } });
    await youPlay("e2", "e4");
    await advance();
    const before = clockLabels();
    await advance(1000);
    expect(clockLabels()).not.toEqual(before);
    await advance(50_000);
    expect(sounds().filter((s) => s === "LowTime")).toHaveLength(1);
    await advance(3000);
    expect(sounds().filter((s) => s === "LowTime")).toHaveLength(1);
  });

  it("PLAY-TESTS: after a move and its reply, the clock of the side to move keeps counting down", async () => {
    maiaPlays("e5", "Nc6");
    await startGame({ ...casual, tc: { minutes: 1, increment: 0 } });
    await youPlay("e2", "e4");
    await advance();
    await advance(5000);
    await youPlay("g1", "f3");
    await advance();
    const maia = () => clockLabels().find((l) => l?.startsWith("Maia:"));
    const yours = () => clockLabels().find((l) => !l?.startsWith("Maia:"));
    const maiaBefore = maia();
    expect(yours()).toMatch(/0:5[45]/);
    await advance(3000);
    expect(yours()).toMatch(/0:5[12]/);
    expect(maia()).toBe(maiaBefore);
  });

  it("PLAY-TESTS: a flag that falls ends the game on time", async () => {
    maiaPlays("e5");
    await startGame({ ...casual, tc: { minutes: 1, increment: 0 } });
    await youPlay("e2", "e4");
    await advance();
    await advance(61_000);
    expect(screen.getByText("Black wins on time")).toBeTruthy();
    expect(sounds()).toContain("Defeat");
    const shown = clockLabels();
    await advance(1000);
    expect(clockLabels()).toEqual(shown);
  });

  it("PLAY-TESTS: picking up a piece shows the prepared move you are learning, gone after the move", async () => {
    await startGame();
    act(() => {
      board.props?.onSelect?.("e2" as never);
    });
    expect(screen.getByTestId("board").dataset.shapes).toBe("1");
    await youPlay("e2", "e4");
    expect(screen.getByTestId("board").dataset.shapes).toBe("0");
  });

  it("PLAY-TESTS: with colours, your position is evaluated while you think, not on the opponent's move", async () => {
    (evaluate as Mock).mockResolvedValue({ lines: [] });
    maiaPlays("Nf6");
    await startGame({ ...casual, colours: true });
    expect((evaluate as Mock).mock.calls.map((c) => c[0])).toEqual([START_KEY]);
    await youPlay("e2", "e4");
    expect(evaluate).toHaveBeenCalledTimes(1);
    await advance();
    expect(evaluate).toHaveBeenCalledTimes(2);
  });

  it("PLAY-TESTS: a rated game is kept from your first move, as lost, on the device and in your history", async () => {
    maiaPlays("e5");
    await startGame(rated);
    expect(localStorage.getItem(CURRENT)).toBeNull();
    await youPlay("e2", "e4");
    expect(
      JSON.parse(localStorage.getItem(CURRENT) ?? "{}").moves,
    ).toHaveLength(1);
    expect(games()[0]).toMatchObject({
      result: "0-1",
      termination: "Abandoned",
    });
    expect(flushGames).toHaveBeenCalledTimes(1);
    await advance();
    expect(
      JSON.parse(localStorage.getItem(CURRENT) ?? "{}").moves,
    ).toHaveLength(2);
    expect(flushGames).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(flushGames).toHaveBeenCalledTimes(2);
  });

  it("PLAY-TESTS: a rated game that ends is no longer kept on the device, and leaving no longer warns", async () => {
    await startGame(rated);
    await youPlay("e2", "e4");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Resign/ }));
    });
    expect(localStorage.getItem(CURRENT)).toBeNull();
    expect(games()[0]).toMatchObject({ termination: "Resignation" });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(flushGames).toHaveBeenCalledTimes(1);
  });

  it("PLAY-TESTS: leaving an unfinished game saves it in your history; leaving before your first move does not", async () => {
    await startGame();
    cleanup();
    expect(games()).toHaveLength(0);
    await startGame();
    await youPlay("e2", "e4");
    expect(games()).toHaveLength(0);
    cleanup();
    expect(games()).toHaveLength(1);
    expect(games()[0]).toMatchObject({
      result: "*",
      termination: "Unfinished",
    });
  });

  it("PLAY-TESTS: the move list scrolls itself to the newest move, once per move", async () => {
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(400);
    const scrolled = vi.spyOn(Element.prototype, "scrollTop", "set");
    maiaPlays("e5");
    await startGame();
    expect(scrolled).not.toHaveBeenCalled();
    await youPlay("e2", "e4");
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(scrolled).toHaveBeenLastCalledWith(400);
    await advance();
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it("PLAY-TESTS: opening a game's review ends the game; closing it shows the setup", async () => {
    await startGame();
    expect(screen.getByTestId("board")).toBeTruthy();
    useGames.setState((s) => ({
      data: {
        ...s.data,
        games: [
          { id: "g1", source: "practice", moves: [] } as unknown as ReturnType<
            typeof games
          >[number],
        ],
      },
    }));
    await act(async () => {
      useApp.setState({ openGameId: "g1" });
    });
    expect(screen.getByText("Game review")).toBeTruthy();
    await act(async () => {
      useApp.setState({ openGameId: null });
    });
    expect(screen.getByRole("button", { name: "Start game" })).toBeTruthy();
  });

  it("PLAY-TESTS: closing a review brings back the rated game still in progress", async () => {
    useGames.setState((s) => ({
      data: {
        ...s.data,
        games: [
          { id: "g1", source: "practice", moves: [] } as unknown as ReturnType<
            typeof games
          >[number],
        ],
      },
    }));
    useApp.setState({ openGameId: "g1" });
    await act(async () => {
      render(<PlayView />);
    });
    expect(screen.getByText("Game review")).toBeTruthy();
    keepRatedGame(["e4", "e5"], {
      white: 170_000,
      black: 175_000,
      running: "white",
    });
    await act(async () => {
      useApp.setState({ openGameId: null });
    });
    expect(screen.getByText(/Game resumed\./)).toBeTruthy();
  });

  it("PLAY-TESTS: a resumed game waits for Maia to load, and Try again loads her again after a failure", async () => {
    useMaia.setState({ status: "idle" });
    (loadMaia as Mock).mockRejectedValueOnce(new Error("No network"));
    keepRatedGame(["e4", "e5"], {
      white: 170_000,
      black: 175_000,
      running: "white",
    });
    await act(async () => {
      render(<PlayView />);
    });
    expect(screen.getByText("No network")).toBeTruthy();
    expect(engine.terminate).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    });
    expect(loadMaia).toHaveBeenCalledTimes(2);
    expect(engine.terminate).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Game resumed\./)).toBeTruthy();
  });

  it("PLAY-TESTS: the colour in the setup follows a new rating run about an opening", async () => {
    const blackRep = newRepertoire("p", "Sicilian", "black");
    useApp.setState((s) => ({
      data: { ...s.data, repertoires: [whiteRep, blackRep] },
    }));
    localStorage.setItem(PREFS, JSON.stringify(casual));
    await act(async () => {
      render(<PlayView />);
    });
    const black = () => screen.getByRole("button", { name: "♚ Black" });
    expect(black().className).not.toContain("primary");
    await act(async () => {
      useApp.setState((s) => ({
        data: {
          ...s.data,
          profiles: [
            {
              ...profile,
              ratingRuns: [
                {
                  id: "r2",
                  name: "Sicilian",
                  startedAt: 5,
                  repId: blackRep.id,
                },
              ],
            },
          ],
        },
      }));
    });
    expect(black().className).toContain("primary");
  });

  it("PLAY-TESTS: a level picked for rated games goes back to the fair one when the tempo's category changes", async () => {
    localStorage.setItem(PREFS, JSON.stringify(rated));
    await act(async () => {
      render(<PlayView />);
    });
    const slider = () =>
      screen.getByRole("slider", {
        name: /Opponent strength/,
      }) as HTMLInputElement;
    const fair = slider().value;
    act(() => {
      fireEvent.change(slider(), { target: { value: "2200" } });
    });
    expect(slider().value).toBe("2200");
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: "10+0" }));
    });
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: "3+2" }));
    });
    expect(slider().value).toBe(fair);
  });

  it("PLAY-TESTS: the setup choices are remembered, but not a level taken over from a game", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ ...casual, level: 1200 }));
    useApp.setState({ playSetup: { color: "white", label: "x", level: 1900 } });
    await act(async () => {
      render(<PlayView />);
    });
    act(() => {
      fireEvent.click(
        screen.getByRole("checkbox", { name: /pick up a piece/ }),
      );
    });
    expect(JSON.parse(localStorage.getItem(PREFS) ?? "{}")).toMatchObject({
      hints: false,
      level: 1200,
    });
  });

  it("PLAY-TESTS: with no level saved, a level picked in a setup taken over from a game is not remembered", async () => {
    localStorage.setItem(PREFS, JSON.stringify(casual));
    useApp.setState({ playSetup: { color: "white", label: "x", level: 1900 } });
    await act(async () => {
      render(<PlayView />);
    });
    act(() => {
      fireEvent.change(
        screen.getByRole("slider", { name: /Opponent strength/ }),
        { target: { value: "1500" } },
      );
    });
    const saved = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
    expect(saved).toMatchObject({ hints: true });
    expect(saved).not.toHaveProperty("level");
  });

  it("PLAY-TESTS: the opponent's first moves are all ticked again when your colour changes", async () => {
    useApp.setState({ playStart: line(["e4"]) });
    localStorage.setItem(PREFS, JSON.stringify(casual));
    await act(async () => {
      render(<PlayView />);
    });
    const e5 = () => screen.getByRole("checkbox", { name: /e5/ });
    act(() => {
      fireEvent.click(e5());
    });
    expect((e5() as HTMLInputElement).checked).toBe(false);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "♚ Black" }));
    });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "♔ White" }));
    });
    expect((e5() as HTMLInputElement).checked).toBe(true);
  });
});
