// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../lib/i18n/i18n";
import { useApp } from "../lib/storage/store";
import { App } from "./App";

vi.mock("../lib/skills/courses/courses", async (original) => ({
  ...(await original<typeof import("../lib/skills/courses/courses")>()),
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

describe("first start", { tags: ["acceptance"] }, () => {
  it("STABLE-KEYS: removing a player keeps the next player's row, its focus and its label", () => {
    useApp.setState({ loaded: true });
    render(<App />);
    const add = screen.getByRole("button", { name: t("start.addPlayer") });
    fireEvent.click(add);
    fireEvent.click(add);
    const [, ann, bob] = screen.getAllByPlaceholderText(t("start.name"));
    fireEvent.change(ann, { target: { value: "Ann" } });
    fireEvent.change(bob, { target: { value: "Bob" } });
    bob.focus();

    fireEvent.click(screen.getAllByTitle(t("start.remove"))[0]);

    expect(document.activeElement).toBe(bob);
    expect(screen.getByLabelText(t("start.player", { n: 2 }))).toBe(bob);
    expect(bob).toHaveProperty("value", "Bob");
  });
});
