// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CourseNotes } from "./CourseNotes";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("course notes", () => {
  it("STABLE-KEYS: two equal notes both show, with no duplicate-key warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <CourseNotes
        title="My course"
        source="Chapter 1"
        fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        sans={[]}
        notes={["Develop.", "Develop."]}
      />,
    );
    expect(screen.getAllByText("Develop.")).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });
});
