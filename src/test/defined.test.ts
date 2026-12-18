import { describe, expect, it } from "vitest";
import { defined } from "./defined";

describe("defined", { tags: ["acceptance"] }, () => {
  it("C1: returns a present value unchanged", () => {
    const moves = new Map([["e4", 1]]);
    const value: number = defined(moves.get("e4"), "the move e4");
    expect(value).toBe(1);
  });

  it("C1: fails naming what was missing when the value is undefined", () => {
    const moves = new Map<string, number>();
    expect(() => defined(moves.get("e5"), "the move e5")).toThrow(
      "expected the move e5, got undefined",
    );
  });

  it("C1: fails naming what was missing when the value is null", () => {
    expect(() => defined("e4 e5".match(/c5/), "a c5 in the line")).toThrow(
      "expected a c5 in the line, got null",
    );
  });
});
