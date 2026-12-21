import { describe, expect, it, vi } from "vitest";
import { keyAfter, line } from "../test/lines";
import { learnBatch } from "./learnOrder";
import { addLine, newRepertoire } from "./repertoire";
import { syncCards } from "./srs";

// No practice line holds any new move, so whole lines fall back.
vi.mock("./practiceLines", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./practiceLines")>()),
  practiceLines: () => [],
}));

describe("whole lines with new moves on no practice line", () => {
  it("teaches the new moves on no line last, in tree order", () => {
    // Tree order: e4, Nf3 (vs e5), Nf3 (vs c5), d4 (vs c6).
    let r = newRepertoire("p", "R", "white");
    for (const l of [
      ["e4", "e5", "Nf3"],
      ["e4", "c5", "Nf3"],
      ["e4", "c6", "d4"],
    ])
      r = addLine(r, line(l));
    const byKey = new Map(
      [[], ["e4", "e5"], ["e4", "c5"]].map((m) => [keyAfter(m), m.join(" ")]),
    );
    const batch = learnBatch(syncCards(r), () => undefined, {
      wholeLines: true,
    });
    expect(batch.map((i) => `${byKey.get(i.from) ?? "?"} | ${i.san}`)).toEqual([
      " | e4",
      "e4 e5 | Nf3",
      "e4 c5 | Nf3",
    ]);
  });
});
