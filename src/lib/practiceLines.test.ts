import { describe, expect, it } from "vitest";
import { lineFromSans, START_KEY } from "./chess";
import { positionReach, practiceLines, type ShareOf } from "./practiceLines";
import { addLine, newRepertoire } from "./repertoire";

const rep = (side: "white" | "black", ...lines: string[][]) => {
  let r = newRepertoire("p", "R", side);
  for (const l of lines) r = addLine(r, lineFromSans(l)!);
  return r;
};
const sans = (l: { steps: { san: string }[] }) =>
  l.steps.map((s) => s.san).join(" ");
const keyAfter = (moves: string[]) => lineFromSans(moves)!.at(-1)!.to;

describe("practice lines", () => {
  const r = rep(
    "white",
    ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4"],
    ["e4", "e5", "Nf3", "d6", "d4"],
    ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4"],
    ["e4", "c6", "d4"],
  );
  // After 1.e4: c5 52%, e5 30%, c6 10%; after 2.Nf3 (vs e5): Nc6 80%, d6 5%.
  const share: ShareOf = (key, san) => {
    const at: Record<string, Record<string, number>> = {
      [keyAfter(["e4"])]: { c5: 0.52, e5: 0.3, c6: 0.1 },
      [keyAfter(["e4", "e5", "Nf3"])]: { Nc6: 0.8, d6: 0.05 },
    };
    return at[key] ? (at[key][san] ?? 0) : undefined;
  };

  it("plays every line to its end, the most frequent first", () => {
    const lines = practiceLines(r, START_KEY, share);
    expect(lines.map(sans)).toEqual([
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4",
      "e4 e5 Nf3 Nc6 Bb5 a6 Ba4",
      "e4 c6 d4",
      "e4 e5 Nf3 d6 d4",
    ]);
    expect(lines[0].reach).toBeCloseTo(0.52);
    expect(lines[3].reach).toBeCloseTo(0.015);
    expect(lines.every((l) => l.known)).toBe(true);
  });

  it("starts from a branch", () => {
    const lines = practiceLines(r, keyAfter(["e4", "e5"]), share);
    expect(lines.map(sans)).toEqual(["Nf3 Nc6 Bb5 a6 Ba4", "Nf3 d6 d4"]);
  });

  it("takes replies as equally often where nothing is known, and says so", () => {
    const lines = practiceLines(r, START_KEY, () => undefined);
    // c5 and c6 each a third of the games, in the order of the tree; the two e5 lines a sixth each.
    expect(lines.map(sans)).toEqual([
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4",
      "e4 c6 d4",
      "e4 e5 Nf3 Nc6 Bb5 a6 Ba4",
      "e4 e5 Nf3 d6 d4",
    ]);
    expect(lines.every((l) => !l.known)).toBe(true);
  });

  it("covers a transposition with a line through it", () => {
    const t = rep(
      "white",
      ["d4", "Nf6", "c4", "e6", "Nc3"],
      ["c4", "e6", "d4", "Nf6", "Nc3"],
    );
    const lines = practiceLines(t, START_KEY, () => undefined);
    expect(lines.map(sans).sort()).toEqual([
      "c4 e6 d4 Nf6 Nc3",
      "d4 Nf6 c4 e6 Nc3",
    ]);
    expect(lines.filter((l) => l.via !== undefined)).toHaveLength(1);
  });

  it("has no lines where nothing is prepared", () => {
    expect(practiceLines(r, keyAfter(["d4"]), share)).toEqual([]);
  });
});

describe("position-reach: how often each position is reached", {
  tags: ["acceptance"],
}, () => {
  // Two move orders into the same position: 1.e4 e5 2.Nf3 Nc6 (0.3 × 0.8) and 1.Nf3 Nc6 2.e4 e5 (0.5 × 0.6).
  const r = rep(
    "white",
    ["e4", "e5", "Nf3", "Nc6", "Bc4"],
    ["Nf3", "Nc6", "e4", "e5"],
    ["e4", "c5", "c3"],
  );
  const share: ShareOf = (key, san) => {
    const at: Record<string, Record<string, number>> = {
      [keyAfter(["e4"])]: { e5: 0.3 },
      [keyAfter(["e4", "e5", "Nf3"])]: { Nc6: 0.8 },
      [keyAfter(["Nf3"])]: { Nc6: 0.5 },
      [keyAfter(["Nf3", "Nc6", "e4"])]: { e5: 0.6 },
    };
    return at[key] ? (at[key][san] ?? 0) : undefined;
  };
  const reach = positionReach(r, START_KEY, share);

  it("position-reach: multiplies the opponent shares along the way, your own moves count fully", () => {
    expect(reach.get(START_KEY)).toBe(1);
    expect(reach.get(keyAfter(["e4"]))).toBe(1);
    expect(reach.get(keyAfter(["e4", "e5"]))).toBeCloseTo(0.3);
    expect(reach.get(keyAfter(["Nf3", "Nc6"]))).toBeCloseTo(0.5);
  });

  it("position-reach: a transposed position takes its most often met move order", () => {
    expect(reach.get(keyAfter(["e4", "e5", "Nf3", "Nc6"]))).toBeCloseTo(0.3);
    expect(reach.get(keyAfter(["e4", "e5", "Nf3", "Nc6", "Bc4"]))).toBeCloseTo(
      0.3,
    );
  });

  it("position-reach: a prepared reply nobody plays still counts a little", () => {
    expect(reach.get(keyAfter(["e4", "c5"]))).toBeCloseTo(0.001);
  });

  it("position-reach: starts from a branch", () => {
    const from = positionReach(r, keyAfter(["Nf3"]), share);
    expect(from.get(keyAfter(["Nf3"]))).toBe(1);
    expect(from.get(keyAfter(["Nf3", "Nc6", "e4", "e5"]))).toBeCloseTo(0.3);
    expect(from.has(START_KEY)).toBe(false);
  });
});
