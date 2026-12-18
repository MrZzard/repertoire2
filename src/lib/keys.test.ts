import { describe, expect, it } from "vitest";
import { isPress, rovingIndex, stepIndex } from "./keys";

describe("isPress", () => {
  it("presses on Enter and Space only", () => {
    expect(isPress("Enter")).toBe(true);
    expect(isPress(" ")).toBe(true);
    expect(isPress("a")).toBe(false);
    expect(isPress("Tab")).toBe(false);
  });
});

describe("rovingIndex", () => {
  const all = [true, true, true];
  it("moves to the next and previous tab, wrapping at the ends", () => {
    expect(rovingIndex("ArrowRight", 0, all)).toBe(1);
    expect(rovingIndex("ArrowRight", 2, all)).toBe(0);
    expect(rovingIndex("ArrowLeft", 0, all)).toBe(2);
    expect(rovingIndex("ArrowDown", 1, all)).toBe(2);
    expect(rovingIndex("ArrowUp", 1, all)).toBe(0);
  });
  it("goes to the first and last tab on Home and End", () => {
    expect(rovingIndex("Home", 2, all)).toBe(0);
    expect(rovingIndex("End", 0, all)).toBe(2);
  });
  it("skips disabled tabs", () => {
    const some = [true, false, true, false];
    expect(rovingIndex("ArrowRight", 0, some)).toBe(2);
    expect(rovingIndex("ArrowRight", 2, some)).toBe(0);
    expect(rovingIndex("ArrowLeft", 0, some)).toBe(2);
    expect(rovingIndex("End", 0, some)).toBe(2);
    expect(rovingIndex("Home", 2, [false, true, true])).toBe(1);
  });
  it("ignores other keys", () => {
    expect(rovingIndex("Enter", 0, all)).toBeNull();
    expect(rovingIndex("a", 0, all)).toBeNull();
  });
});

describe("stepIndex", () => {
  it("steps by one with the arrows, staying inside the range", () => {
    expect(stepIndex("ArrowRight", 3, 10)).toBe(4);
    expect(stepIndex("ArrowUp", 3, 10)).toBe(4);
    expect(stepIndex("ArrowLeft", 3, 10)).toBe(2);
    expect(stepIndex("ArrowDown", 3, 10)).toBe(2);
    expect(stepIndex("ArrowLeft", 0, 10)).toBe(0);
    expect(stepIndex("ArrowRight", 10, 10)).toBe(10);
  });
  it("jumps to the ends on Home and End", () => {
    expect(stepIndex("Home", 5, 10)).toBe(0);
    expect(stepIndex("End", 5, 10)).toBe(10);
  });
  it("starts from the start when nothing is picked yet", () => {
    expect(stepIndex("ArrowRight", null, 10)).toBe(0);
    expect(stepIndex("ArrowLeft", null, 10)).toBe(0);
  });
  it("ignores other keys", () => {
    expect(stepIndex("Enter", 3, 10)).toBeNull();
  });
});
