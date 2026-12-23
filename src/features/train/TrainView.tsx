import { useEffect, useMemo, useState } from "react";
import { formatLine } from "../../lib/chess/chess";
import { rich, t, useLang } from "../../lib/i18n/i18n";
import {
  edgeId,
  findPath,
  inTrainDepth,
  maxMyMoveNumber,
  myEdgesInOrder,
  type Repertoire,
  reachable,
  setPaused,
  setTrainDepth,
} from "../../lib/repertoire/repertoire";
import { activeRep, useApp } from "../../lib/storage/store";
import { buildQueue, isLeech, resetCards, State } from "../../lib/training/srs";
import { repTraining } from "../../lib/training/today";
import { focusOnMount } from "../../lib/util/focus";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { Menu } from "../../ui/Menu";
import { DeckTabs } from "./DeckTabs";
import { LineReviewSession } from "./LineReview";
import { MistakesTrain } from "./MistakesTrain";
import { PracticeSession } from "./PracticeLines";
import { type QItem, ReviewSession } from "./ReviewSession";
import {
  LearnNewMoves,
  RepSessionSettings,
  TodayTrain,
  useTrainPrefs,
} from "./TodayTrain";

type Mode = "review" | "lines" | "line-review" | "learn";

/** Today's session over everything; one repertoire; or the mistakes from your own games. */
export function TrainView() {
  const rep = useApp(activeRep);
  const deck = useApp((s) => s.trainDeck);
  if (deck === "mistakes") return <MistakesTrain />;
  if (!rep || deck === "today") return <TodayTrain />;
  return <RepertoireTrain rep={rep} />;
}

function RepertoireTrain({ rep }: { rep: Repertoire }) {
  useLang();
  const scope = useApp((s) => s.trainScope);
  const trainFrom = useApp((s) => s.trainFrom);
  const [mode, setMode] = useState<Mode | null>(null);
  // Whole lines or single cards: this repertoire's own setting, synced (also used by today's session).
  const [prefs] = useTrainPrefs();
  const { wholeLines } = repTraining(rep, prefs);
  // Freeze the queue when a session starts so grading doesn't reshuffle it.
  const [queue, setQueue] = useState<QItem[]>([]);

  const scopePath = useMemo(
    () => (scope ? findPath(rep, scope) : []),
    [rep, scope],
  );
  const scopeKeys = useMemo(
    () => (scope && scopePath ? reachable(rep.positions, scope) : undefined),
    [rep, scope, scopePath],
  );
  const allBranchEdges = useMemo(
    () =>
      myEdgesInOrder(rep).filter((e) => !scopeKeys || scopeKeys.has(e.from)),
    [rep, scopeKeys],
  );
  // Only up to the repertoire's training depth: the deeper moves wait.
  const branchEdges = useMemo(() => {
    const inDepth = inTrainDepth(rep);
    return allBranchEdges.filter((e) => inDepth(e.from));
  }, [rep, allBranchEdges]);
  const maxMove = useMemo(() => maxMyMoveNumber(rep), [rep]);
  const updateRep = useApp((s) => s.updateRep);
  const setDepth = (d: number | undefined) =>
    updateRep(
      rep.id,
      (r) => setTrainDepth(r, d && d < maxMove ? d : undefined),
      "training depth",
      { undoable: false },
    );
  const [resetting, setResetting] = useState(false);
  const togglePause = () => {
    updateRep(
      rep.id,
      (r) => setPaused(r, !rep.paused),
      rep.paused ? "resume training" : "pause training",
      { undoable: false },
    );
    useApp
      .getState()
      .showToast(
        t(rep.paused ? "tv.resumed" : "tv.paused", { name: rep.name }),
      );
  };

  // The branch may have disappeared (pruned, or synced from another device).
  const lost = !!scope && !scopePath;
  useEffect(() => {
    if (lost) trainFrom(null);
  }, [lost, trainFrom]);
  if (lost) return null;
  if (mode === "review")
    return (
      <ReviewSession rep={rep} initial={queue} onExit={() => setMode(null)} />
    );
  if (mode === "line-review")
    return (
      <LineReviewSession
        rep={rep}
        items={queue}
        start={scopePath ?? []}
        onExit={() => setMode(null)}
      />
    );
  if (mode === "learn")
    return <LearnNewMoves repId={rep.id} onExit={() => setMode(null)} />;
  if (mode === "lines")
    return (
      <PracticeSession
        rep={rep}
        start={scopePath ?? []}
        onExit={() => setMode(null)}
      />
    );

  const now = Date.now();
  const c = { due: 0, fresh: 0, learned: 0 };
  for (const e of branchEdges) {
    const card = rep.cards[edgeId(e.from, e.uci)];
    if (!card) continue;
    if (card.state === State.New) c.fresh++;
    else {
      c.learned++;
      if (card.due <= now) c.due++;
    }
  }
  const total = c.fresh + c.learned;
  const deeper = allBranchEdges.length - branchEdges.length;
  const depth = rep.trainDepth;

  const startReview = () => {
    // Only what is due: new moves come from Learn new moves, as on Today.
    setQueue(
      buildQueue(rep, { newLimit: 0, subtreeOf: scopeKeys }).map((i) => ({
        ...i,
        kind: i.isNew ? "learn" : "review",
      })),
    );
    setMode(wholeLines ? "line-review" : "review");
  };

  const startDrill = () => {
    setQueue(
      branchEdges.map((e) => {
        const id = edgeId(e.from, e.uci);
        const isNew = rep.cards[id]?.state === State.New;
        return {
          id,
          from: e.from,
          uci: e.uci,
          san: e.san,
          isNew,
          kind: isNew ? "learn" : "review",
        };
      }),
    );
    setMode("review");
  };

  const learnedAny = allBranchEdges.some(
    (e) => rep.cards[edgeId(e.from, e.uci)]?.state !== State.New,
  );
  const leeches = allBranchEdges.filter((e) =>
    isLeech(rep.cards[edgeId(e.from, e.uci)]),
  );
  const startCount = c.due;
  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }} className="stack">
      <DeckTabs />
      <div className="card card-pad stack">
        <div className="row wrap">
          <h2>{t("tv.title", { name: rep.name })}</h2>
          <span className="spacer" />
          {scope && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => trainFrom(null)}
            >
              <Icon name="x" size={14} /> {t("tv.whole")}
            </button>
          )}
          <Menu
            label={t("tv.more", { name: rep.name })}
            items={[
              rep.paused
                ? { label: t("tv.resume"), icon: "train", onClick: togglePause }
                : { label: t("tv.pause"), icon: "pause", onClick: togglePause },
              ...(scope && total > 0 && !rep.paused
                ? [
                    {
                      label: t("tv.drill", { n: total }),
                      icon: "target" as const,
                      onClick: startDrill,
                    },
                  ]
                : []),
              ...(learnedAny
                ? [
                    {
                      label: t(scope ? "tv.resetBranch" : "tv.resetAll"),
                      icon: "undo" as const,
                      danger: true,
                      onClick: () => setResetting(true),
                    },
                  ]
                : []),
            ]}
          />
        </div>
        {scope && (
          <div className="notice small">
            {rich("tv.onlyBranch", {
              line: formatLine((scopePath ?? []).map((p) => p.san)),
            })}
          </div>
        )}
        {rep.paused && (
          <div className="notice row wrap" style={{ gap: 8 }}>
            <span style={{ flex: 1, minWidth: 200 }}>
              {rich("tv.pausedNotice")}
            </span>
            <button
              type="button"
              className="btn sm primary"
              onClick={togglePause}
            >
              <Icon name="train" size={14} /> {t("tv.resumeBtn")}
            </button>
          </div>
        )}
        {total === 0 ? (
          <div className="empty">
            {deeper > 0
              ? t("tv.emptyDeeper", { depth: depth ?? "" })
              : scope
                ? t("tv.emptyBranch")
                : t("tv.empty")}
          </div>
        ) : (
          <>
            <div className="stat-row">
              <div className="stat">
                <b className="tone-due">{c.due}</b>
                <span>{t("tr.due")}</span>
              </div>
              <div className="stat">
                <b className="tone-accent">{c.fresh}</b>
                <span>{t("tr.new")}</span>
              </div>
              <div className="stat">
                <b>{c.learned}</b>
                <span>{t("tr.reviewed")}</span>
              </div>
            </div>
            <div className="progress" title={t("tv.progressTitle")}>
              <div
                style={{ width: `${(c.learned / Math.max(1, total)) * 100}%` }}
              />
            </div>
            {!c.due && c.fresh > 0 && (
              <div className="help">{t("tv.nothingDue", { n: c.fresh })}</div>
            )}
          </>
        )}
        {allBranchEdges.length > 0 && (
          <div className="train-choices">
            <div className="stack" style={{ gap: 4 }}>
              <button
                type="button"
                className="btn primary"
                disabled={rep.paused || !startCount}
                onClick={startReview}
              >
                <Icon name="train" size={16} />{" "}
                {t("tr.review", { n: startCount })}
              </button>
              <span className="small muted">{t("tv.reviewHelp")}</span>
            </div>
            <div className="stack" style={{ gap: 4 }}>
              <button
                type="button"
                className="btn"
                disabled={rep.paused || !c.fresh}
                onClick={() => setMode("learn")}
              >
                <Icon name="plus" size={16} />{" "}
                {t("tr.learnNew", { n: c.fresh })}
              </button>
              <span className="small muted">{t("tv.learnHelp")}</span>
            </div>
            <div className="stack" style={{ gap: 4 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setMode("lines")}
              >
                <Icon name="tree" size={16} />{" "}
                {t(scope ? "tv.practiceHere" : "tv.practice")}
              </button>
              <span className="small muted">
                {depth
                  ? t("tv.practiceHelpDepth", { depth })
                  : t("tv.practiceHelp")}
              </span>
            </div>
          </div>
        )}
        {allBranchEdges.length > 0 && (
          <details className="advanced">
            <summary className="small muted">
              {t("tv.settingsSummary", {
                style: t(wholeLines ? "tv.wholeLines" : "tv.singleCards"),
                depth: depth ? t("tv.upTo", { n: depth }) : t("tv.allMoves"),
              })}
            </summary>
            <div className="stack" style={{ gap: 12, marginTop: 10 }}>
              {maxMove > 1 && (
                <DepthSetting
                  depth={depth}
                  maxMove={maxMove}
                  total={total}
                  deeper={deeper}
                  onChange={setDepth}
                />
              )}
              <RepSessionSettings rep={rep} />
            </div>
          </details>
        )}
        {leeches.length > 0 && (
          <details className="advanced">
            <summary className="small muted">
              {t("tv.leeches", { n: leeches.length })}
            </summary>
            <div className="stack" style={{ gap: 6, marginTop: 8 }}>
              <div className="help">{t("tv.leechHelp")}</div>
              {leeches.map((e) => {
                const path = findPath(rep, e.from) ?? [];
                const card = rep.cards[edgeId(e.from, e.uci)];
                return (
                  <div
                    key={edgeId(e.from, e.uci)}
                    className="row wrap small"
                    style={{ gap: 6 }}
                  >
                    <span style={{ flex: 1, minWidth: 180 }}>
                      {formatLine([...path.map((p) => p.san), e.san])}{" "}
                      <span className="muted">
                        {t("tv.missedTimes", { n: card.lapses })}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() => useApp.getState().openLine(path)}
                    >
                      <Icon name="board" size={14} /> {t("tr.openBuild")}
                    </button>
                  </div>
                );
              })}
            </div>
          </details>
        )}
        {!!depth && total > 0 && c.fresh === 0 && deeper > 0 && (
          <div className="notice small">{rich("tv.allLearned", { depth })}</div>
        )}
      </div>
      {resetting && (
        <ResetDialog
          rep={rep}
          ids={
            scope
              ? new Set(allBranchEdges.map((e) => edgeId(e.from, e.uci)))
              : undefined
          }
          branch={
            scope ? formatLine((scopePath ?? []).map((p) => p.san)) : null
          }
          onClose={() => setResetting(false)}
        />
      )}
      <details className="card card-pad help">
        <summary>
          <b className="tone-text">{t("tv.howTitle")}</b>
        </summary>
        <div className="stack" style={{ gap: 6, marginTop: 8 }}>
          {(
            ["tv.how1", "tv.how2", "tv.how3", "tv.how4", "tv.how5"] as const
          ).map((k) => (
            <div key={k}>{rich(k)}</div>
          ))}
        </div>
      </details>
    </div>
  );
}

/** Training progress back to the start, for the whole repertoire or one branch. Undoable. */
function ResetDialog({
  rep,
  ids,
  branch,
  onClose,
}: {
  rep: Repertoire;
  ids?: Set<string>;
  branch: string | null;
  onClose: () => void;
}) {
  useLang();
  const cards = Object.entries(rep.cards).filter(([id]) => !ids || ids.has(id));
  const learned = cards.filter(([, c]) => c.state !== State.New).length;
  const confirm = () => {
    const { updateRep, undoLast, showToast } = useApp.getState();
    updateRep(
      rep.id,
      (r) => resetCards(r, ids),
      t(branch ? "undo.resetBranch" : "undo.resetAll"),
    );
    onClose();
    showToast(
      t(branch ? "tv.resetToastBranch" : "tv.resetToast", { n: cards.length }),
      { label: t("tr.undo"), run: undoLast },
    );
  };
  return (
    <Dialog
      title={
        branch
          ? t("tv.resetTitleBranch")
          : t("tv.resetTitle", { name: rep.name })
      }
      onClose={onClose}
    >
      <div>
        {branch
          ? rich("tv.resetBodyBranch", { n: cards.length, branch, learned })
          : rich("tv.resetBody", { n: cards.length, learned })}
      </div>
      <div className="help">{t("tv.resetUndo")}</div>
      <div className="row wrap">
        <span className="spacer" />
        <button
          type="button"
          className="btn ghost"
          ref={focusOnMount}
          onClick={onClose}
        >
          {t("tr.cancel")}
        </button>
        <button type="button" className="btn danger solid" onClick={confirm}>
          {t("tv.reset")}
        </button>
      </div>
    </Dialog>
  );
}

/** How deep this repertoire is trained: − / + per move, up to the end of the lines. */
function DepthSetting({
  depth,
  maxMove,
  total,
  deeper,
  onChange,
}: {
  depth: number | undefined;
  maxMove: number;
  total: number;
  deeper: number;
  onChange: (d: number | undefined) => void;
}) {
  useLang();
  const shown = depth ?? maxMove;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="muted">{t("tv.trainUpTo")}</span>
        <button
          type="button"
          className="btn sm icon"
          aria-label={t("tv.lessDeep")}
          title={t("tv.lessDeepTitle")}
          disabled={shown <= 1}
          onClick={() => onChange(shown - 1)}
        >
          −
        </button>
        <b className="num depth-value">
          {depth ? t("tv.depthMove", { n: depth }) : t("tv.depthEnd")}
        </b>
        <button
          type="button"
          className="btn sm icon"
          aria-label={t("tv.deeper")}
          title={t("tv.deeperTitle")}
          disabled={!depth}
          onClick={() => onChange(shown + 1)}
        >
          +
        </button>
        {depth ? (
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => onChange(undefined)}
          >
            {t("tv.allMovesBtn")}
          </button>
        ) : null}
      </div>
      <div className="small muted">
        {depth
          ? t("tv.depthInfo", { total, depth, deeper })
          : t("tv.depthAll", { max: maxMove })}
      </div>
    </div>
  );
}
