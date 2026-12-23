import { t, useLang } from "../../lib/i18n/i18n";
import { activeRep, useApp } from "../../lib/storage/store";
import { mistakeCounts } from "../../lib/training/mistakes";
import { useTodayPlan } from "../../lib/training/today";
import { useMyMistakes } from "./useMyMistakes";

/** Today's session, one repertoire, or the mistakes deck. */
export function DeckTabs() {
  useLang();
  const rep = useApp(activeRep);
  const deck = useApp((s) => s.trainDeck);
  const setTrainDeck = useApp((s) => s.setTrainDeck);
  const cards = useMyMistakes();
  const due = mistakeCounts(cards).due;
  const today = useTodayPlan().total;
  const current = !rep && deck === "repertoire" ? "today" : deck;
  return (
    <div className="deck-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={current === "today"}
        className={current === "today" ? "on" : ""}
        onClick={() => setTrainDeck("today")}
      >
        {t("td.today")}{" "}
        {today > 0 && <span className="badge due">{today}</span>}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={current === "repertoire"}
        className={current === "repertoire" ? "on" : ""}
        disabled={!rep}
        onClick={() => setTrainDeck("repertoire")}
      >
        {rep
          ? `${rep.side === "white" ? "♔" : "♚"} ${rep.name}`
          : t("td.repertoire")}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={current === "mistakes"}
        className={current === "mistakes" ? "on" : ""}
        onClick={() => setTrainDeck("mistakes")}
      >
        {t("mt.myMistakes")}{" "}
        {due > 0 && <span className="badge due">{due}</span>}
      </button>
    </div>
  );
}
