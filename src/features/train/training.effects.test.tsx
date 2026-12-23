// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { Rating } from "ts-fsrs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { START_KEY } from "../../lib/chess/chess";
import { playMoveSound } from "../../lib/device/sound";
import { nullMoveKey } from "../../lib/games/analyzer";
import { setLang } from "../../lib/i18n/i18n";
import { loadShareOf } from "../../lib/repertoire/lineShares";
import {
  addLine,
  newRepertoire,
  type Repertoire,
} from "../../lib/repertoire/repertoire";
import { type AppData, EMPTY_DATA, useApp } from "../../lib/storage/store";
import { saveNow } from "../../lib/storage/sync";
import type { MistakeCard } from "../../lib/training/mistakes";
import {
  buildQueue,
  gradeCard,
  newCard,
  syncCards,
} from "../../lib/training/srs";
import { keyAfter, line } from "../../test/lines";
import type { Board } from "../../ui/Board";
import { LineReviewSession } from "./LineReview";
import { MistakeSession } from "./MistakesTrain";
import { PracticeSession } from "./PracticeLines";
import { type QItem, ReviewSession } from "./ReviewSession";
import { LearnNewMoves, TodayTrain } from "./TodayTrain";

type BoardProps = Parameters<typeof Board>[0];

// The training screens' effects, run in a DOM (#55): when each runs and what it does, recorded before its hook changed.
// The board's chessground, the sounds, the saving and the Lichess counts are stand-ins; the stores and the rest of the
// screens are real.

const board: { props: BoardProps | null } = { props: null };
vi.mock("../../ui/Board", async (original) => ({
  ...(await original<typeof import("../../ui/Board")>()),
  Board: (props: BoardProps) => {
    board.props = props;
    return <div data-testid="board" />;
  },
}));
vi.mock("../../lib/device/sound", async (original) => ({
  ...(await original<typeof import("../../lib/device/sound")>()),
  playSound: vi.fn(),
  playMoveSound: vi.fn(),
}));
vi.mock("../../lib/storage/sync", async (original) => ({
  ...(await original<typeof import("../../lib/storage/sync")>()),
  saveNow: vi.fn(() => Promise.resolve({ ok: true })),
}));
vi.mock("../../lib/repertoire/lineShares", async (original) => ({
  ...(await original<typeof import("../../lib/repertoire/lineShares")>()),
  loadShareOf: vi.fn(() => Promise.resolve(() => undefined)),
}));

const profile = {
  id: "p",
  name: "Tester",
  color: "#888",
  ratings: [],
  speeds: [],
  updatedAt: 1,
} as unknown as AppData["profiles"][number];

/** A repertoire of these lines, with a card for each of your moves. */
function repOf(side: "white" | "black", ...lines: string[][]): Repertoire {
  let rep = newRepertoire("p", "Open games", side);
  for (const sans of lines) rep = addLine(rep, line(sans));
  return syncCards(rep);
}

/** The repertoires in the store, the first one selected. */
function keep(...reps: Repertoire[]) {
  useApp.setState({
    data: {
      ...EMPTY_DATA,
      profiles: [profile],
      repertoires: reps,
      activeProfileId: "p",
      activeRepId: reps[0]?.id ?? null,
    },
  });
}

/** Your move on the board, from one square to another. */
const youPlay = (from: string, to: string) =>
  act(() => {
    board.props?.onMove?.(from, to);
  });

/** Time passes; promises that were waiting settle. */
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const shown = () => board.props?.position;
const text = () => document.body.textContent ?? "";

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
  board.props = null;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("TRAIN-TESTS: Practice lines", { tags: ["acceptance"] }, () => {
  const practise = async (rep: Repertoire) => {
    keep(rep);
    render(<PracticeSession rep={rep} start={[]} onExit={() => {}} />);
    await advance(0);
  };

  it("TRAIN-TESTS: finds its lines once and shows the first one", async () => {
    const rep = repOf("white", ["e4", "e5", "Nf3"], ["e4", "c5", "Nf3"]);
    await practise(rep);
    expect(text()).toContain("Line 1 of 2");
    expect(text()).toContain("Your move.");
    expect(shown()).toBe(START_KEY);
    await youPlay("e2", "e4");
    await advance(1000);
    expect(loadShareOf).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: the opponent plays the line's move after 700 ms at the start, 450 ms later on", async () => {
    await practise(repOf("black", ["e4", "e5", "Nf3", "Nc6"]));
    expect(text()).toContain("Opponent…");
    await advance(699);
    expect(shown()).toBe(START_KEY);
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4"]));
    expect(text()).toContain("Your move.");
    await youPlay("e7", "e5");
    await advance(449);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4", "e5", "Nf3"]));
  });

  it("TRAIN-TESTS: the opponent's move comes with the author's note on its position", async () => {
    const rep = repOf("black", ["e4", "e5"]);
    await practise({ ...rep, notes: { [keyAfter(["e4"])]: "The open game." } });
    await advance(700);
    expect(text()).toContain("The open game.");
  });

  it("TRAIN-TESTS: at the end of a line, on to the next one after 1400 ms", async () => {
    await practise(repOf("white", ["e4", "e5", "Nf3"]));
    await youPlay("e2", "e4");
    await advance(450);
    await youPlay("g1", "f3");
    expect(text()).toContain("End of the line ✓");
    await advance(1399);
    expect(text()).not.toContain("All 1 lines played ✓");
    await advance(1);
    expect(text()).toContain("All 1 lines played ✓");
    expect(text()).toContain("2 right, 0 wrong.");
  });

  it("TRAIN-TESTS: a line with a mistake comes again after 1600 ms, as the next try", async () => {
    await practise(repOf("white", ["e4", "e5", "Nf3"]));
    await youPlay("d2", "d4");
    expect(text()).toContain("Your repertoire plays e4 here.");
    await advance(650);
    expect(shown()).toBe(START_KEY);
    await youPlay("e2", "e4");
    await advance(450);
    await youPlay("g1", "f3");
    expect(text()).toContain("End of the line — once more, without a mistake.");
    await advance(1599);
    expect(text()).not.toContain("try 2");
    await advance(1);
    expect(text()).toContain("Line 1 of 1 · try 2");
    expect(shown()).toBe(START_KEY);
  });
});

describe("TRAIN-TESTS: Review in whole lines", { tags: ["acceptance"] }, () => {
  const rep = repOf("white", ["e4", "e5", "Nf3"]);
  const review = async (
    onDone?: (s: { good: number; bad: number }) => void,
  ) => {
    keep(rep);
    const items = buildQueue(rep, { newLimit: 99 });
    const session = () => (
      <LineReviewSession
        rep={rep}
        items={items}
        start={[]}
        onExit={() => {}}
        onDone={onDone}
      />
    );
    const { rerender } = render(session());
    await advance(0);
    /** The screen rendered again, with new props. */
    return () => rerender(session());
  };
  /** The line played through: your two moves, the opponent's reply after its delay. */
  const playLine = async () => {
    await youPlay("e2", "e4");
    await advance(450);
    await youPlay("g1", "f3");
  };

  it("TRAIN-TESTS: the first line starts on open, its new move taught with an arrow", async () => {
    await review();
    expect(text()).toContain("line 1");
    expect(text()).toContain("New move: play e4");
    expect(board.props?.shapes).toHaveLength(1);
    expect(board.props?.movable).toBe("white");
  });

  it("TRAIN-TESTS: the opponent's move is played for you after 450 ms, then the next move is taught", async () => {
    await review();
    await youPlay("e2", "e4");
    expect(board.props?.movable).toBeNull();
    await advance(449);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    expect(text()).toContain("New move: play Nf3");
  });

  it("TRAIN-TESTS: leaving during the opponent's delay leaves no timer to play its move", async () => {
    await review();
    await youPlay("e2", "e4");
    await advance(200);
    cleanup();
    vi.mocked(playMoveSound).mockClear();
    await advance(1000);
    expect(playMoveSound).not.toHaveBeenCalled();
  });

  it("TRAIN-TESTS: at the end of a line, the next one after 900 ms: the new moves once more, without help", async () => {
    await review();
    await playLine();
    expect(text()).toContain("Line done ✓");
    await advance(899);
    expect(text()).toContain("line 1");
    await advance(1);
    expect(text()).toContain("line 2");
    expect(text()).toContain("Your new moves once more, without help.");
    expect(shown()).toBe(START_KEY);
    expect(board.props?.shapes).toHaveLength(0);
  });

  it("TRAIN-TESTS: at the end of today's part, the score is handed over once and saved", async () => {
    const onDone = vi.fn();
    await review(onDone);
    await playLine();
    await advance(900);
    await playLine();
    await advance(900);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ good: 2, bad: 0 });
    expect(saveNow).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: at the end of a session on its own, it saves and shows the result", async () => {
    await review();
    await playLine();
    await advance(900);
    await playLine();
    await advance(900);
    expect(saveNow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading").textContent).toBe("Session complete 🎉");
    expect(text()).toContain("2lines");
  });

  it("TRAIN-TESTS: rendered again after the end, the score is still handed over once", async () => {
    const onDone = vi.fn();
    const again = await review(onDone);
    await playLine();
    await advance(900);
    await playLine();
    await advance(900);
    again();
    await advance(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(saveNow).toHaveBeenCalledTimes(1);
  });
});

describe("TRAIN-TESTS: Review by cards", { tags: ["acceptance"] }, () => {
  const rep = repOf("white", ["e4", "e5", "Nf3"]);
  /** The cards to review: new ones to learn, or all of them as reviews. */
  const cards = (kind: "learn" | "review"): QItem[] =>
    buildQueue(rep, { newLimit: 99 }).map((i) => ({ ...i, kind }));
  const reviewCards = async (
    initial: QItem[],
    onDone?: (s: { good: number; bad: number }) => void,
  ) => {
    keep(rep);
    const session = () => (
      <ReviewSession
        rep={rep}
        initial={initial}
        onExit={() => {}}
        onDone={onDone}
      />
    );
    const { rerender } = render(session());
    await advance(0);
    /** The screen rendered again, with new props. */
    return () => rerender(session());
  };

  it("TRAIN-TESTS: a card from the start is asked after 50 ms, a new move with its arrow", async () => {
    await reviewCards(cards("learn"));
    expect(shown()).toBe(START_KEY);
    expect(board.props?.shapes).toHaveLength(0);
    await advance(49);
    expect(text()).not.toContain("New move: play e4");
    await advance(1);
    expect(text()).toContain("New move: play e4");
    expect(board.props?.shapes).toHaveLength(1);
  });

  it("TRAIN-TESTS: a card further on shows the position before, then the opponent's last move after 450 ms", async () => {
    await reviewCards(cards("review").slice(1));
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(449);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    expect(board.props?.movable).toBe("white");
  });

  it("TRAIN-TESTS: after a right answer, the next card is set up 700 ms later: a new move comes back without help", async () => {
    await reviewCards(cards("learn").slice(0, 1));
    await advance(50);
    await youPlay("e2", "e4");
    expect(text()).toContain("Remember it!");
    await advance(699);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(1);
    expect(shown()).toBe(START_KEY);
    await advance(50);
    expect(text()).not.toContain("New move");
    expect(board.props?.shapes).toHaveLength(0);
  });

  it("TRAIN-TESTS: at the end of today's part, the score is handed over once and saved", async () => {
    const onDone = vi.fn();
    await reviewCards(cards("review").slice(1), onDone);
    await advance(450);
    await youPlay("g1", "f3");
    await advance(700);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ good: 1, bad: 0 });
    expect(saveNow).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: at the end of a session on its own, it saves and shows the result", async () => {
    await reviewCards(cards("review").slice(1));
    await advance(450);
    await youPlay("g1", "f3");
    await advance(700);
    expect(saveNow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading").textContent).toBe("Session complete 🎉");
  });

  it("replay-line: a new card that replays its line shows the start position, then each move 450 ms apart, then asks for the move", async () => {
    const [, nf3] = cards("learn");
    await reviewCards([{ ...nf3, replay: "line" }]);
    expect(shown()).toBe(START_KEY);
    await advance(449);
    expect(shown()).toBe(START_KEY);
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4"]));
    expect(text()).not.toContain("New move: play Nf3");
    await advance(450);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    expect(text()).toContain("New move: play Nf3");
  });
  it("replay-line: a new card that continues shows only the opponent's last move", async () => {
    const [, nf3] = cards("learn");
    await reviewCards([{ ...nf3, replay: "last" }]);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(450);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    expect(text()).toContain("New move: play Nf3");
  });
  it("bound-other-sessions: the recall test of a card that replayed its line shows only the last move", async () => {
    const [, nf3] = cards("learn");
    await reviewCards([{ ...nf3, replay: "line" }]);
    await advance(900);
    await youPlay("g1", "f3");
    expect(text()).toContain("Remember it!");
    await advance(700);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(450);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    expect(text()).not.toContain("New move");
  });

  it("TRAIN-TESTS: rendered again after the end, the score is still handed over once", async () => {
    const onDone = vi.fn();
    const again = await reviewCards(cards("review").slice(1), onDone);
    await advance(450);
    await youPlay("g1", "f3");
    await advance(700);
    again();
    await advance(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(saveNow).toHaveBeenCalledTimes(1);
  });
});

describe("TRAIN-TESTS: Frequent mistakes", { tags: ["acceptance"] }, () => {
  /** A mistake from one of your games: Ke2 after 1.e4 e5, where Nf3 was fine. */
  const mistake = (threat?: string[]): MistakeCard => ({
    id: "m|p|ke2",
    profileId: "p",
    key: keyAfter(["e4", "e5"]),
    side: "white",
    line: ["e4", "e5"],
    played: "Ke2",
    best: ["Nf3"],
    answer: ["Nf3"],
    bestEval: 30,
    playedEval: -80,
    ...(threat ? { threat } : {}),
    kind: "mistake",
    games: [],
    card: newCard(),
    createdAt: 1,
    updatedAt: 1,
  });
  const drill = async (
    card: MistakeCard,
    onDone?: (s: { good: number; bad: number }) => void,
  ) => {
    useApp.setState({
      data: {
        ...EMPTY_DATA,
        profiles: [profile],
        activeProfileId: "p",
        mistakes: [card],
      },
    });
    const session = () => (
      <MistakeSession initial={[card]} onExit={() => {}} onDone={onDone} />
    );
    const { rerender } = render(session());
    await advance(0);
    /** The screen rendered again, with new props. */
    return () => rerender(session());
  };
  /** The card answered right, then on to the next one: the end, with one card. */
  const youPlayAndGoOn = async () => {
    await advance(500);
    await youPlay("g1", "f3");
    act(() => screen.getByRole("button", { name: /Next/ }).click());
    await advance(0);
  };

  it("TRAIN-TESTS: a card shows the position before, then its own position after 500 ms", async () => {
    await drill(mistake());
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(499);
    expect(shown()).toBe(keyAfter(["e4"]));
    await advance(1);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
  });

  it("TRAIN-TESTS: a card of an overlooked threat first asks for the opponent's threat", async () => {
    await drill(mistake(["Qh4"]));
    await advance(500);
    expect(shown()).toBe(nullMoveKey(keyAfter(["e4", "e5"])));
    expect(text()).toContain("what was your opponent threatening?");
  });

  it("TRAIN-TESTS: a right answer grades the card and leaves the move on the board", async () => {
    await drill(mistake());
    await advance(500);
    await youPlay("g1", "f3");
    await advance(1000);
    expect(useApp.getState().data.mistakes?.[0].card.reps).toBe(1);
    expect(shown()).toBe(keyAfter(["e4", "e5", "Nf3"]));
  });

  it("TRAIN-TESTS: at the end of today's part, the score is handed over once and saved", async () => {
    const onDone = vi.fn();
    await drill(mistake(), onDone);
    await youPlayAndGoOn();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ good: 1, bad: 0 });
    expect(saveNow).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: rendered again after the end, the score is still handed over once", async () => {
    const onDone = vi.fn();
    const again = await drill(mistake(), onDone);
    await youPlayAndGoOn();
    again();
    await advance(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(saveNow).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: at the end of a session on its own, it saves and shows the result", async () => {
    await drill(mistake());
    await youPlayAndGoOn();
    expect(saveNow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading").textContent).toBe("Session complete 🎉");
    expect(text()).toContain("1found");
  });

  it("TRAIN-TESTS: a retried card shows the card as the store has it now, not as it was queued", async () => {
    await drill(mistake());
    await advance(500);
    await youPlay("e1", "e2");
    const [graded] = useApp.getState().data.mistakes ?? [];
    expect(graded?.card.reps).toBe(1);
    act(() =>
      useApp.setState((s) => ({
        data: {
          ...s.data,
          mistakes: [
            { ...graded, games: [{ id: "g2", label: "Blitz vs Ana", ply: 3 }] },
          ],
        },
      })),
    );
    await advance(800);
    await youPlay("g1", "f3");
    act(() => screen.getByRole("button", { name: /Next/ }).click());
    await advance(500);
    expect(text()).toContain("Blitz vs Ana");
  });

  it("TRAIN-TESTS: a card removed from the store mid-session is still shown, and the session finishes", async () => {
    await drill(mistake());
    act(() => useApp.setState((s) => ({ data: { ...s.data, mistakes: [] } })));
    await advance(500);
    expect(shown()).toBe(keyAfter(["e4", "e5"]));
    await youPlay("g1", "f3");
    act(() => screen.getByRole("button", { name: /Next/ }).click());
    await advance(0);
    expect(screen.getByRole("heading").textContent).toBe("Session complete 🎉");
  });
});

describe("TRAIN-TESTS: Today", { tags: ["acceptance"] }, () => {
  /** A repertoire of 1.e4 alone, its card due for review. */
  const dueRep = (name: string): Repertoire => {
    const rep = repOf("white", ["e4"]);
    const cards = Object.fromEntries(
      Object.entries(rep.cards).map(([id, c]) => [
        id,
        { ...gradeCard(c, Rating.Good), due: 0 },
      ]),
    );
    return { ...rep, name, cards };
  };
  /** Today's reviews, started from the Home shortcut. */
  const startToday = async (...reps: Repertoire[]) => {
    keep(...reps);
    useApp.setState({ todayAutostart: "review" });
    render(<TodayTrain />);
    await advance(0);
  };
  /** The card of the part on screen answered, and the session on to the next part. */
  const answer = async () => {
    await advance(50);
    await youPlay("e2", "e4");
    await advance(700);
  };
  const active = () => useApp.getState().data.activeRepId;

  it("TRAIN-TESTS: a Home shortcut starts the session once and is cleared", async () => {
    await startToday(dueRep("Open games"));
    expect(text()).toContain("part 1 of 1");
    expect(useApp.getState().todayAutostart).toBeNull();
  });

  it("TRAIN-TESTS: learning new moves loads the counts once and shows the first batch", async () => {
    const rep = repOf("white", ["e4", "e5", "Nf3"]);
    keep(rep);
    render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
    await advance(0);
    expect(text()).toContain("keep learning until you stop");
    await advance(50);
    expect(text()).toContain("New move: play e4");
    await youPlay("e2", "e4");
    await advance(1000);
    expect(loadShareOf).toHaveBeenCalledTimes(1);
  });

  it("bound-interface: the next batch's first card continues from the last card of the batch before", async () => {
    const opening = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3"];
    const rep = repOf("white", opening);
    keep(rep);
    render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
    await advance(0);
    /** The card on screen set up after `wait` ms, answered, and the next one coming. */
    const play = async (wait: number, from: string, to: string) => {
      await advance(wait);
      await youPlay(from, to);
      await advance(700);
    };
    // The first batch, e4, Nf3 and Bc4: each taught, then each asked once more.
    for (let round = 0; round < 2; round++) {
      await play(50, "e2", "e4");
      await play(450, "g1", "f3");
      await play(450, "f1", "c4");
    }
    // The next batch's d3 goes on from Bc4: only the opponent's 4...Nf6 is played.
    await advance(0);
    expect(shown()).toBe(keyAfter(opening.slice(0, 5)));
    await advance(450);
    expect(text()).toContain("New move: play d3");
  });

  it("whole-line: with whole lines on, a line of any length is taught to its end, asked once more, then the next line", async () => {
    const long = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3"];
    const rep = {
      ...repOf("white", long, ["e4", "c5", "Nf3"]),
      wholeLines: true,
    };
    keep(rep);
    render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
    await advance(0);
    const squares: [string, string, string][] = [
      ["e4", "e2", "e4"],
      ["Nf3", "g1", "f3"],
      ["Bc4", "f1", "c4"],
      ["d3", "d2", "d3"],
    ];
    const playLine = async (taught: boolean) => {
      for (const [san, from, to] of squares) {
        if (taught) expect(text()).toContain(`New move: play ${san}`);
        else expect(text()).not.toContain("New move");
        await youPlay(from, to);
        await advance(450);
      }
      expect(text()).toContain("Line done ✓");
      await advance(900);
    };
    await playLine(true);
    expect(shown()).toBe(START_KEY);
    await playLine(false);
    // The Sicilian: 1.e4 is known now, so it is asked, and 2.Nf3 is taught.
    expect(shown()).toBe(START_KEY);
    expect(text()).not.toContain("New move");
    await youPlay("e2", "e4");
    await advance(450);
    expect(shown()).toBe(keyAfter(["e4", "c5"]));
    expect(text()).toContain("New move: play Nf3");
  });

  it("whole-line: a line with a mistake comes back once more after its test, then the next line", async () => {
    const rep = {
      ...repOf("white", ["e4", "e5", "Nf3"], ["e4", "c5", "c3"]),
      wholeLines: true,
    };
    keep(rep);
    render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
    await advance(0);
    const nf3 = async () => {
      await youPlay("g1", "f3");
      await advance(900);
    };
    const e4 = async () => {
      await youPlay("e2", "e4");
      await advance(450);
    };
    await e4();
    await nf3();
    // Without help: a wrong second move, shown with the arrow, then played once more from memory.
    await e4();
    await youPlay("g1", "h3");
    expect(text()).toContain("Play Nf3.");
    await advance(650);
    await nf3();
    await nf3();
    expect(text()).toContain("The moves you missed, once more.");
    expect(shown()).toBe(START_KEY);
    await e4();
    await nf3();
    await e4();
    expect(text()).toContain("New move: play c3");
  });

  it("whole-line: after Stop during the test, only what was not answered yet is taught again", async () => {
    const rep = {
      ...repOf("white", ["e4", "e5", "Nf3"]),
      wholeLines: true,
    };
    keep(rep);
    const open = async () => {
      render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
      await advance(0);
    };
    await open();
    await youPlay("e2", "e4");
    await advance(450);
    await youPlay("g1", "f3");
    await advance(900);
    await youPlay("e2", "e4");
    await advance(450);
    cleanup();
    await open();
    expect(text()).not.toContain("New move");
    await youPlay("e2", "e4");
    await advance(450);
    expect(text()).toContain("New move: play Nf3");
  });

  it("whole-line: goes on with the most played reply, not the first one in the tree", async () => {
    // Of the two replies to 2.Nf3, the second in the tree, 2...d6, is the most played.
    const rep = {
      ...repOf(
        "white",
        ["e4", "c5", "Nf3", "e6", "d4"],
        ["e4", "c5", "Nf3", "d6", "Bb5+"],
      ),
      wholeLines: true,
    };
    const d6 = keyAfter(["e4", "c5", "Nf3"]);
    vi.mocked(loadShareOf).mockResolvedValueOnce((key, san) =>
      key === d6 ? { e6: 0.2, d6: 0.6 }[san] : undefined,
    );
    keep(rep);
    render(<LearnNewMoves repId={rep.id} onExit={() => {}} />);
    await advance(0);
    await youPlay("e2", "e4");
    await advance(450);
    await youPlay("g1", "f3");
    await advance(450);
    expect(shown()).toBe(keyAfter(["e4", "c5", "Nf3", "d6"]));
  });

  it("TRAIN-TESTS: each part of today's session selects its repertoire", async () => {
    const first = dueRep("First");
    const second = dueRep("Second");
    await startToday(second, first);
    const [now, then] = text().includes("First")
      ? [first, second]
      : [second, first];
    expect(active()).toBe(now.id);
    await answer();
    expect(text()).toContain("part 2 of 2");
    expect(active()).toBe(then.id);
  });

  it("TRAIN-TESTS: a part whose repertoire is gone is skipped", async () => {
    const first = dueRep("First");
    const second = dueRep("Second");
    await startToday(first, second);
    const gone = text().includes("First") ? second : first;
    act(() => useApp.getState().deleteRepertoire(gone.id));
    await answer();
    expect(text()).toContain("Today done 🎉");
  });
});
