import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { useAnalysisQueue } from "../lib/games/analyzer";
import type { PlayedGame } from "../lib/games/games";
import { useGames } from "../lib/games/gamesStore";
import { setLang } from "../lib/i18n/i18n";
import { useApp } from "../lib/storage/store";
import { AnalysisPill } from "./AnalysisPill";

// Two games that have not been analysed yet.
const unanalysed = [1, 2].map(
  (n) => ({ id: `p|${n}`, moves: ["e4"] }) as unknown as PlayedGame,
);

// A server render reads each store's initial state, so the tests set that (as controlNames.test.tsx does).
describe("the analysis pill in the top bar", () => {
  beforeEach(async () => {
    await setLang("en-GB");
    const games = useGames.getInitialState();
    Object.assign(games, { data: { ...games.data, games: unanalysed } });
    Object.assign(useAnalysisQueue.getInitialState(), {
      running: true,
      held: false,
    });
  });

  it("shows how many games are left while they are being analysed elsewhere than in Games", () => {
    Object.assign(useApp.getInitialState(), { view: "home" });
    const html = renderToStaticMarkup(createElement(AnalysisPill));
    expect(html).toContain("analysis-pill");
    expect(html).toContain('<span class="num">2</span>');
  });

  it("stays hidden in Games, which shows the analysis itself", () => {
    Object.assign(useApp.getInitialState(), { view: "games" });
    expect(renderToStaticMarkup(createElement(AnalysisPill))).toBe("");
  });
});
