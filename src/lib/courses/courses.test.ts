import { describe, expect, it } from 'vitest';
import { parseCourse } from './pgn';
import { guessKind, guessMateTheme, guessTarget, importCourse, sectionForFen } from './courses';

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

describe('course PGN', () => {
  it('reads the Chessable layout: chapter in White, title in Black, text-only pages', () => {
    const c = parseCourse(CHESSABLE);
    expect(c.chapters.map((x) => x.title)).toEqual(['Rook endings', 'Final Test']);
    const [lucena, words, test] = c.items;
    expect(lucena.title).toBe('Lucena: build a bridge');
    expect(lucena.moves).toEqual(['c1d1', 'd8e7', 'd1d4']);
    expect(lucena.notes[0]).toBe('The plan is known.');
    expect(lucena.notes[1]).toMatch(/^2\. Rd4: Build the bridge$/);
    expect(lucena.shapes).toEqual([{ brush: 'green', orig: 'd1', dest: 'd4' }]);
    expect(words.kind).toBe('lesson');
    expect(test.test).toBe(true);
    expect(guessKind(c.items, c.chapters)).toBe('endgames');
  });

  it('reads the ChessMood layout: numbered chapter headings, unnumbered pattern names', () => {
    const c = parseCourse(CHESSMOOD);
    expect(c.chapters.map((x) => x.title)).toEqual(['BACK RANK MATE', "Blackburne's Mate"]);
    expect(c.items.map((i) => i.chapter)).toEqual([0, 0, 1, 1]);
    expect(c.items[0].mate).toBe(true);
    // 1. Ra7 does not mate: not an alternative.
    expect(c.items[0].alts).toEqual({});
    expect(guessKind(c.items, c.chapters)).toBe('mates');
    expect(guessTarget('mates', c.chapters[0], c.items)).toEqual({ to: 'mate', theme: 'backRankMate' });
    expect(guessTarget('mates', c.chapters[1], c.items)).toEqual({ to: 'mate-new' });
  });

  it('gives stable ids, so a new import of the same file keeps the scores', () => {
    expect(parseCourse(CHESSMOOD).items.map((i) => i.id)).toEqual(parseCourse(CHESSMOOD).items.map((i) => i.id));
    const course = importCourse('aa1e82b9-My_Mates.pgn', CHESSMOOD);
    expect(course.name).toBe('My Mates');
  });

  it('finds the endgame section from the material', () => {
    expect(sectionForFen('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1')).toBe('lucena');
    expect(sectionForFen('8/8/8/3k4/8/1P6/r7/2R1K3 w - - 0 1')).toBe('philidor');
    expect(sectionForFen('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1')).toBe('key-squares');
    expect(sectionForFen('8/8/8/4k3/8/8/3PP3/4K3 w - - 0 1')).toBe('two-pawns');
    expect(sectionForFen('8/8/8/4k3/8/8/1p6/Q3K3 w - - 0 1')).toBe('queen-v-pawn');
    expect(sectionForFen('8/8/8/4k3/8/8/1p6/R3K3 w - - 0 1')).toBe('rook-v-pawn');
    expect(sectionForFen('8/8/8/4k3/8/8/1p6/N3K3 w - - 0 1')).toBe('piece-v-pawn');
    expect(sectionForFen('8/8/8/4k3/8/2B5/1P6/4K3 w - - 0 1')).toBe('bishop-pawn');
    expect(sectionForFen('8/5b2/8/4k3/8/2B5/1P6/4K3 w - - 0 1')).toBe('bishop-endings');
  });

  it('knows the named mates', () => {
    expect(guessMateTheme('EPALUETTE MATE')).toBe('epauletteMate');
    expect(guessMateTheme("COZIO'S MATE")).toBe('dovetailMate');
    expect(guessMateTheme("Boden't Mate")).toBe('bodenMate');
    expect(guessMateTheme('Railroad Mate')).toBeNull();
  });
});
