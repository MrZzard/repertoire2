// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useApp } from "../../lib/storage/store";
import type { RunSpec } from "./SetRunner";
import { SkillsView } from "./SkillsView";

// The Skills screen's scroll to the top, recorded before its hook changed. The tabs' contents and the set runner are
// stand-ins; the store is real.
vi.mock("./skillsProgress", () => ({
  useTactics: () => ({}),
  useEndgameProgress: () => ({}),
}));
vi.mock("../../lib/skills/tactics/progress", async (original) => ({
  ...(await original<typeof import("../../lib/skills/tactics/progress")>()),
  dueReviews: () => [],
}));
vi.mock("../../lib/skills/endgames/progress", async (original) => ({
  ...(await original<typeof import("../../lib/skills/endgames/progress")>()),
  summary: () => ({ due: 0 }),
}));
vi.mock("./TacticsTab", () => ({
  TacticsTab: ({ onRun }: { onRun: (spec: RunSpec) => void }) => (
    <button type="button" onClick={() => onRun({} as RunSpec)}>
      Start a set
    </button>
  ),
}));
vi.mock("./CalculationTab", () => ({ CalculationTab: () => <div /> }));
vi.mock("./CoursesPanel", () => ({ CoursesPanel: () => <div /> }));
vi.mock("./EndgamesView", () => ({ EndgamesView: () => <div /> }));
vi.mock("./SetRunner", () => ({
  SetRunner: ({ onExit }: { onExit: () => void }) => (
    <button type="button" onClick={onExit}>
      Leave the set
    </button>
  ),
}));

const initial = useApp.getState();

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  useApp.setState({ ...initial, skillsTab: "tactics" }, true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const scrolled = () => vi.mocked(window.scrollTo).mock.calls.length;

describe("BEHAVIOUR-KEPT: SkillsView", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: the screen opens at the top", () => {
    render(<SkillsView />);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("BEHAVIOUR-KEPT: another tab, from the tabs or from elsewhere, scrolls to the top", () => {
    render(<SkillsView />);
    vi.mocked(window.scrollTo).mockClear();
    fireEvent.click(screen.getByRole("tab", { name: /calculation/i }));
    expect(scrolled()).toBe(1);
    act(() => useApp.getState().setSkillsTab("courses"));
    expect(scrolled()).toBe(2);
  });

  it("BEHAVIOUR-KEPT: starting a set and leaving it scroll to the top", () => {
    render(<SkillsView />);
    vi.mocked(window.scrollTo).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Start a set" }));
    expect(scrolled()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Leave the set" }));
    expect(scrolled()).toBe(2);
  });
});
