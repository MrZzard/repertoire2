import { beforeEach, describe, expect, it } from "vitest";
import { newProgress } from "../skills/tactics/progress";
import { EMPTY_DATA, type Profile, useApp } from "./store";

const profile: Profile = {
  id: "p",
  name: "Me",
  color: "#000",
  ratings: [],
  speeds: [],
};

beforeEach(() => {
  useApp.setState({
    data: { ...EMPTY_DATA, profiles: [profile], activeProfileId: "p" },
  });
});

const tactics = () => useApp.getState().data.profiles[0].tactics;

describe("tactics progress in the store", () => {
  it("KEPT: changing the tactics progress passes the active player's progress to the change", () => {
    useApp.setState({
      data: {
        ...useApp.getState().data,
        profiles: [{ ...profile, tactics: newProgress(1200) }],
      },
    });
    useApp.getState().updateTactics((p) => ({ ...p, rating: p.rating + 50 }));
    expect(tactics()?.rating).toBe(1250);
  });

  it("KEPT: starting tactics gives the active player the progress of their chosen start rating", () => {
    useApp.getState().startTactics(newProgress(900));
    expect(tactics()?.rating).toBe(900);
  });

  it("KEPT: a change before a start rating is chosen leaves the player without progress", () => {
    useApp.getState().updateTactics((p) => ({ ...p, rating: p.rating + 50 }));
    expect(tactics()).toBeUndefined();
  });
});
