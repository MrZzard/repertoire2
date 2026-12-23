import { useEffect, useState } from "react";
import { type MessageKey, rich, t, useLang } from "../../lib/i18n/i18n";
import { useCoursesVersion } from "../../lib/skills/courses/courses";
import { summary as endgameSummary } from "../../lib/skills/endgames/progress";
import { dueReviews, newProgress } from "../../lib/skills/tactics/progress";
import { type SkillsTab, useApp } from "../../lib/storage/store";
import { useScrollToTop } from "../../lib/util/hooks";
import { Icon } from "../../ui/Icon";
import { CalculationTab } from "./CalculationTab";
import { CoursesPanel } from "./CoursesPanel";
import { EndgamesView } from "./EndgamesView";
import { type RunSpec, SetRunner } from "./SetRunner";
import { useEndgameProgress, useTactics } from "./skillsProgress";
import { TacticsTab } from "./TacticsTab";

const TABS: { id: SkillsTab; label: MessageKey; icon: string }[] = [
  { id: "tactics", label: "sk.tactics", icon: "target" },
  { id: "calculation", label: "sk.calculation", icon: "eye" },
  { id: "endgames", label: "sk.endgames", icon: "endgame" },
  { id: "courses", label: "tt.material", icon: "upload" },
];

/** Tactics, calculation and endgames: the skills next to the opening repertoire. */
export function SkillsView() {
  useLang();
  const tab = useApp((s) => s.skillsTab);
  const setTab = useApp((s) => s.setSkillsTab);
  const tactics = useTactics();
  const endgames = useEndgameProgress();
  const [run, setRun] = useState<RunSpec | null>(null);
  useCoursesVersion();

  // The screen, another tab (set from here or elsewhere) and a set started or left all start at the top.
  useScrollToTop();
  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        if (s.skillsTab !== prev.skillsTab) window.scrollTo({ top: 0 });
      }),
    [],
  );
  const go = (next: RunSpec | null) => {
    setRun(next);
    window.scrollTo({ top: 0 });
  };

  if (run) return <SetRunner spec={run} onExit={() => go(null)} />;

  const badge = (id: SkillsTab) => {
    if (id === "tactics" && tactics) return dueReviews(tactics).length;
    if (id === "endgames") return endgameSummary(endgames).due;
    return 0;
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="tc-tabs" role="tablist">
        {TABS.map((tb) => {
          const n = badge(tb.id);
          return (
            <button
              type="button"
              key={tb.id}
              role="tab"
              aria-selected={tab === tb.id}
              className={`tc-tab ${tab === tb.id ? "active" : ""}`}
              onClick={() => setTab(tb.id)}
            >
              <Icon name={tb.icon as never} size={16} /> {t(tb.label)}
              {n > 0 && <span className="tc-tab-badge">{n}</span>}
            </button>
          );
        })}
      </div>
      {tab === "courses" ? (
        <CoursesPanel />
      ) : tab === "endgames" ? (
        <EndgamesView />
      ) : !tactics ? (
        <StartRating />
      ) : tab === "tactics" ? (
        <TacticsTab progress={tactics} onRun={go} />
      ) : (
        <CalculationTab progress={tactics} onRun={go} />
      )}
    </div>
  );
}

function StartRating() {
  const start = useApp((s) => s.startTactics);
  const [rating, setRating] = useState(1500);
  return (
    <section className="card card-pad stack" style={{ maxWidth: 640 }}>
      <h2 style={{ fontSize: 20 }}>{t("sk.where")}</h2>
      <div className="small" style={{ lineHeight: 1.55 }}>
        {rich("sk.whereHelp")}
      </div>
      <div className="row wrap" style={{ gap: 10 }}>
        <input
          className="input"
          type="number"
          min={600}
          max={2800}
          step={25}
          value={rating}
          onChange={(e) => setRating(Number(e.target.value) || 1500)}
          style={{ width: 120 }}
          aria-label={t("sk.startAria")}
        />
        <button
          type="button"
          className="btn primary"
          onClick={() =>
            start(newProgress(Math.min(2800, Math.max(600, rating))))
          }
        >
          {t("sk.startWith", { n: rating })}
        </button>
      </div>
      <div className="small muted">{t("sk.later")}</div>
    </section>
  );
}
