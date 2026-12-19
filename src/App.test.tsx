// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { useApp } from "./lib/store";

vi.mock("./lib/courses/courses", async (original) => ({
  ...(await original<typeof import("./lib/courses/courses")>()),
  loadCourses: vi.fn(async () => {}),
}));

const initial = useApp.getState();

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  // Not loaded: App renders nothing, so the test sees only what it does on a screen change.
  useApp.setState({ ...initial, loaded: false, view: "home" }, true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BEHAVIOUR-KEPT: App", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: opening the app scrolls to the top", () => {
    render(<App />);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("BEHAVIOUR-KEPT: a screen change scrolls to the top", () => {
    render(<App />);
    vi.mocked(window.scrollTo).mockClear();
    act(() => useApp.getState().setView("settings"));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("BEHAVIOUR-KEPT: a store change that keeps the screen does not scroll", () => {
    render(<App />);
    vi.mocked(window.scrollTo).mockClear();
    act(() => useApp.setState({ trainDeck: "repertoire" }));
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
