import { describe, expect, it } from "vitest";
import {
  guessKind,
  guessMateTheme,
  guessTarget,
  importCourse,
  sectionForFen,
} from "./courses";
import { parseCourse } from "./pgn";

// Small hand-written PGNs in the two common course layouts (no material from real courses).
const CHESSABLE = `[Event "My endgames"]
[White "Rook endings"]
[Black "Lucena: build a bridge"]
[SetUp "1"]
[FEN "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1"]

{The plan is known.} 1. Rd1+ Ke7 2. Rd4 {Build the bridge [%cal Gd1d4]} *

[Event "My endgames"]
[White "Rook endings"]
[Black "Words only"]
[SetUp "1"]
[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]

{Only text here.} 1. -- *

[Event "My endgames"]
[White "Final Test"]
[Black "Test 1"]
[SetUp "1"]
[FEN "8/8/8/8/8/2k5/4p3/4K3 w - - 0 1"]

1. Kxe2 *
`;

const CHESSMOOD = `[White "1. BACK RANK MATE"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"]

1. Ra8# (1. Ra7) *

[White "Example 1"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# *

[White "Blackburne's Mate"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# *

[White "Windmill + Mate"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# *
`;

describe("course PGN", () => {
  it("reads the Chessable layout: chapter in White, title in Black, text-only pages", () => {
    const c = parseCourse(CHESSABLE);
    expect(c.chapters.map((x) => x.title)).toEqual([
      "Rook endings",
      "Final Test",
    ]);
    const [lucena, words, test] = c.items;
    expect(lucena.title).toBe("Lucena: build a bridge");
    expect(lucena.moves).toEqual(["c1d1", "d8e7", "d1d4"]);
    expect(lucena.notes[0]).toBe("The plan is known.");
    expect(lucena.notes[1]).toMatch(/^2\. Rd4: Build the bridge$/);
    expect(lucena.shapes).toEqual([{ brush: "green", orig: "d1", dest: "d4" }]);
    expect(words.kind).toBe("lesson");
    expect(test.test).toBe(true);
    expect(guessKind(c.items, c.chapters)).toBe("endgames");
  });

  it("reads the ChessMood layout: numbered chapter headings, unnumbered pattern names", () => {
    const c = parseCourse(CHESSMOOD);
    expect(c.chapters.map((x) => x.title)).toEqual([
      "BACK RANK MATE",
      "Blackburne's Mate",
    ]);
    expect(c.items.map((i) => i.chapter)).toEqual([0, 0, 1, 1]);
    expect(c.items[0].mate).toBe(true);
    // 1. Ra7 does not mate: not an alternative.
    expect(c.items[0].alts).toEqual({});
    expect(guessKind(c.items, c.chapters)).toBe("mates");
    expect(guessTarget("mates", c.chapters[0], c.items)).toEqual({
      to: "mate",
      theme: "backRankMate",
    });
    expect(guessTarget("mates", c.chapters[1], c.items)).toEqual({
      to: "mate-new",
    });
  });

  it("gives stable ids, so a new import of the same file keeps the scores", () => {
    expect(parseCourse(CHESSMOOD).items.map((i) => i.id)).toEqual(
      parseCourse(CHESSMOOD).items.map((i) => i.id),
    );
    const course = importCourse("aa1e82b9-My_Mates.pgn", CHESSMOOD);
    expect(course.name).toBe("My Mates");
  });

  it("finds the endgame section from the material", () => {
    expect(sectionForFen("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1")).toBe("lucena");
    expect(sectionForFen("8/8/8/3k4/8/1P6/r7/2R1K3 w - - 0 1")).toBe(
      "philidor",
    );
    expect(sectionForFen("8/8/8/4k3/8/8/4P3/4K3 w - - 0 1")).toBe(
      "key-squares",
    );
    expect(sectionForFen("8/8/8/4k3/8/8/3PP3/4K3 w - - 0 1")).toBe("two-pawns");
    expect(sectionForFen("8/8/8/4k3/8/8/1p6/Q3K3 w - - 0 1")).toBe(
      "queen-v-pawn",
    );
    expect(sectionForFen("8/8/8/4k3/8/8/1p6/R3K3 w - - 0 1")).toBe(
      "rook-v-pawn",
    );
    expect(sectionForFen("8/8/8/4k3/8/8/1p6/N3K3 w - - 0 1")).toBe(
      "piece-v-pawn",
    );
    expect(sectionForFen("8/8/8/4k3/8/2B5/1P6/4K3 w - - 0 1")).toBe(
      "bishop-pawn",
    );
    expect(sectionForFen("8/5b2/8/4k3/8/2B5/1P6/4K3 w - - 0 1")).toBe(
      "bishop-endings",
    );
  });

  it("knows the named mates", () => {
    expect(guessMateTheme("EPALUETTE MATE")).toBe("epauletteMate");
    expect(guessMateTheme("COZIO'S MATE")).toBe("dovetailMate");
    expect(guessMateTheme("Boden't Mate")).toBe("bodenMate");
    expect(guessMateTheme("Railroad Mate")).toBeNull();
  });
});

describe("courses sync", () => {
  it("merges two devices: the newer copy wins, a deletion wins over an older copy", async () => {
    const { mergeCourses } = await import("./courses");
    const a = importCourse("a.pgn", CHESSMOOD, 1);
    const b = { ...importCourse("b.pgn", CHESSMOOD, 2), id: "c-b" };
    const aNew = { ...a, updatedAt: 10, kind: "tactics" as const };
    const merged = mergeCourses(
      { app: "repertoire2-courses", version: 1, courses: [a, b], deleted: {} },
      {
        app: "repertoire2-courses",
        version: 1,
        courses: [aNew],
        deleted: { "c-b": 5 },
      },
    );
    expect(merged.courses.map((c) => [c.id, c.kind])).toEqual([
      [a.id, "tactics"],
    ]);
    expect(merged.deleted).toEqual({ "c-b": 5 });
  });

  it("maps tactics chapters to motifs and mixed tests", () => {
    const ch = (title: string) =>
      guessTarget("tactics", { index: 0, title }, [
        { chapter: 0, kind: "puzzle" } as never,
      ]);
    expect(ch("DISCOVERED CHECK")).toEqual({
      to: "tactic",
      theme: "discoveredCheck",
    });
    expect(ch("Double Check")).toEqual({ to: "tactic", theme: "doubleCheck" });
    expect(ch("DECOY / ATTRACTION")).toEqual({
      to: "tactic",
      theme: "attraction",
    });
    expect(ch("DISTRACTION")).toEqual({ to: "tactic", theme: "deflection" });
    expect(ch("COUNTER-THREATS")).toEqual({
      to: "tactic",
      theme: "defensiveMove",
    });
    expect(ch("WINDMILL")).toEqual({ to: "tactic-new" });
    expect(ch("MIXED TACTICS")).toEqual({ to: "tactic-test" });
  });
});

describe("course puzzles are fair", () => {
  const PGN = `[White "1. PIN"]
[SetUp "1"]
[FEN "8/5pp1/7k/5n2/1B6/4P2P/6P1/6K1 b - - 0 1"]

1... Nxe3 $4 2. Bd2 *

[White "Shown with an engine swing"]
[SetUp "1"]
[FEN "8/5pp1/7k/5n2/1B6/4P2P/6P1/6K1 b - - 0 1"]

{[%evp 0,2,124,323,334]} 1... Nxe3 2. Bd2 *

[White "A whole game"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# *

[White "Long line"]
[SetUp "1"]
[FEN "4k3/8/8/8/8/8/8/R3K3 w - - 0 1"]

1. Ra7 Kd8 2. Kd2 Ke8 3. Ke3 Kd8 4. Ke4 Ke8 5. Ke5 *
`;
  const c = parseCourse(PGN);

  it("starts after the opponent’s mistake, so you play the punishing move", () => {
    for (const item of c.items.slice(0, 2)) {
      expect(item.side).toBe("white");
      expect(item.moves).toEqual(["b4d2"]);
      expect(item.sans).toEqual(["Nxe3", "Bd2"]);
      expect(item.bookFen).toMatch(/ b - - 0 1$/);
    }
  });

  it("keeps a game from the first move as something to read", () => {
    expect(c.items[2].kind).toBe("lesson");
  });

  it("stops a long line after your third move (the rest is shown afterwards)", () => {
    expect(c.items[3].moves.length).toBe(5);
    expect(c.items[3].sans.length).toBe(9);
  });
});
