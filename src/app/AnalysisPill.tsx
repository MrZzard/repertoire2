import { needsAnalysis, useAnalysisQueue } from "../lib/games/analyzer";
import { useGames } from "../lib/games/gamesStore";
import { t } from "../lib/i18n/i18n";
import { useApp } from "../lib/storage/store";
import { Icon } from "../ui/Icon";

/** In the top bar while games are being analysed (elsewhere than in Games): how many are left. Apart from GamesView,
 *  so the top bar does not bring the Games view's code into the first load. */
export function AnalysisPill() {
  const queue = useAnalysisQueue();
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const waiting = useGames((s) => s.data.games.filter(needsAnalysis).length);
  if (view === "games" || !waiting || !(queue.running || queue.held))
    return null;
  return (
    <button
      type="button"
      className="btn sm ghost analysis-pill"
      onClick={() => setView("games")}
      title={
        queue.held
          ? t("gv.pillHeld", { n: waiting })
          : t("gv.pillRun", { n: waiting })
      }
    >
      <Icon name="games" size={14} />
      <span className="num">{waiting}</span>
    </button>
  );
}
