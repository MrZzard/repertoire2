import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  lineFromSans,
  moveFromBoard,
  playSan,
  START_KEY,
  sanToUci,
  uciToArrow,
} from "../../lib/chess/chess";
import { isGoodToo } from "../../lib/engine/checkMove";
import { formatEval, moveNo } from "../../lib/games/analysis";
import { nullMoveKey } from "../../lib/games/analyzer";
import { t, useLang } from "../../lib/i18n/i18n";
import { activeRep, useApp } from "../../lib/storage/store";
import { type SaveResult, saveNow } from "../../lib/storage/sync";
import {
  cardThemes,
  explainCard,
  type MistakeCard,
  mistakeCounts,
  mistakeQueue,
  mistakesToPgn,
  themeCounts,
} from "../../lib/training/mistakes";
import { formatInterval, Rating, State } from "../../lib/training/srs";
import { THEME_ADVICE, THEME_NAMES } from "../../lib/training/themes";
import { useTodayPlan } from "../../lib/training/today";
import { downloadText } from "../../lib/util/download";
import { focusOnMount } from "../../lib/util/focus";
import { useKey, useScrollToTop, useTimers } from "../../lib/util/hooks";
import { keyedTexts } from "../../lib/util/listKeys";
import { Board, type Shape, sideCircle } from "../../ui/Board";
import { Icon } from "../../ui/Icon";
import { SavedNote, saveMessage } from "../../ui/SaveIndicator";
import { ThemeChips } from "../../ui/ThemeChips";
import { shuffle } from "./random";
import { PositionLinks, useFlash } from "./TrainView";

function useMyMistakes(): MistakeCard[] {
  const all = useApp((s) => s.data.mistakes);
  const profileId = useApp((s) => s.data.activeProfileId);
  return useMemo(
    () => (all ?? []).filter((m) => m.profileId === profileId),
    [all, profileId],
  );
}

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

export function MistakesTrain() {
  useLang();
  const cards = useMyMistakes();
  const setView = useApp((s) => s.setView);
  const [session, setSession] = useState<MistakeCard[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const themes = useMemo(
    () => [...themeCounts(cards)].sort((a, b) => b[1] - a[1]),
    [cards],
  );

  if (session)
    return <MistakeSession initial={session} onExit={() => setSession(null)} />;
  const c = mistakeCounts(cards);

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }} className="stack">
      <DeckTabs />
      <div className="card card-pad stack">
        <h2>{t("mt.title")}</h2>
        {cards.length === 0 ? (
          <div className="empty stack" style={{ gap: 10 }}>
            <div>{t("mt.empty")}</div>
            <div>
              <button
                type="button"
                className="btn primary"
                onClick={() => setView("games")}
              >
                <Icon name="games" size={16} /> {t("mt.goGames")}
              </button>
            </div>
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
                <span>{t("tr.learned")}</span>
              </div>
            </div>
            {!c.due && c.fresh > 0 && (
              <div className="help">{t("mt.nothingDue", { n: c.fresh })}</div>
            )}
            <div className="row wrap">
              <button
                type="button"
                className="btn primary"
                disabled={!c.due}
                onClick={() => setSession(mistakeQueue(cards, 0))}
              >
                <Icon name="train" size={16} /> {t("tr.review", { n: c.due })}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!c.fresh}
                onClick={() =>
                  setSession(
                    mistakeQueue(cards, Infinity).filter(
                      (m) => m.card.state === State.New,
                    ),
                  )
                }
                title={t("mt.learnNewTitle")}
              >
                <Icon name="plus" size={16} />{" "}
                {t("mt.learnNew", { n: c.fresh })}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setSession(shuffle(cards))}
                title={t("mt.drillTitle")}
              >
                <Icon name="target" size={16} />{" "}
                {t("mt.drill", { n: cards.length })}
              </button>
            </div>
          </>
        )}
      </div>
      {themes.length > 0 && (
        <div className="card card-pad stack" style={{ gap: 8 }}>
          <h3>{t("mt.comingBack")}</h3>
          <div className="theme-counts">
            {themes.map(([th, n]) => (
              <span key={th} className="theme-chip" title={THEME_ADVICE[th]}>
                {THEME_NAMES[th]} <b className="num">×{n}</b>
              </span>
            ))}
          </div>
          <div className="help">
            {t("mt.mostCommon", {
              theme: THEME_NAMES[themes[0][0]],
              advice: THEME_ADVICE[themes[0][0]],
            })}
          </div>
        </div>
      )}
      {cards.length > 0 && (
        <div className="card card-pad stack">
          <div className="row wrap">
            <h3>{t("mt.yourCards")}</h3>
            <span className="spacer" />
            <button
              type="button"
              className="btn sm ghost"
              title={t("mt.pgnTitle")}
              onClick={() =>
                downloadText(
                  `my-mistakes-${new Date().toISOString().slice(0, 10)}.pgn`,
                  mistakesToPgn(cards),
                  "application/x-chess-pgn",
                )
              }
            >
              <Icon name="download" size={14} /> PGN
            </button>
            <button
              type="button"
              className="btn sm ghost"
              title={t("mt.copyTitle")}
              onClick={() =>
                navigator.clipboard?.writeText(mistakesToPgn(cards)).then(
                  () =>
                    useApp
                      .getState()
                      .showToast(t("mt.copied", { n: cards.length })),
                  () => useApp.getState().showToast(t("mt.copyFailed")),
                )
              }
            >
              <Icon name="copy" size={14} /> {t("mt.copy")}
            </button>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setShowAll((x) => !x)}
            >
              {showAll ? t("mt.hide") : t("mt.showAll", { n: cards.length })}
            </button>
          </div>
          {showAll && <CardList cards={cards} />}
        </div>
      )}
      <div className="card card-pad help stack" style={{ gap: 6 }}>
        <b className="tone-text">{t("mt.howTitle")}</b>
        <div>{t("mt.how1")}</div>
        <div>{t("mt.how2")}</div>
      </div>
    </div>
  );
}

function CardList({ cards }: { cards: MistakeCard[] }) {
  useLang();
  const { deleteMistakes, restoreMistakes, showToast, openGame } =
    useApp.getState();
  const now = Date.now();
  return (
    <div className="card-list">
      {[...cards]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((c) => (
          <div key={c.id} className="card-row">
            <span>
              <b>
                {moveNo(c.line.length)}
                {c.played}
              </b>{" "}
              → {c.best[0]} <ThemeChips themes={cardThemes(c)} />{" "}
              <span className="small muted">
                {c.games[0]?.label}
                {c.games.length > 1 ? ` (+${c.games.length - 1})` : ""}
              </span>
            </span>
            <span className="spacer" />
            <span className="small faint">
              {c.card.reps === 0
                ? t("mt.newWord")
                : c.card.due <= now
                  ? t("mt.dueWord")
                  : t("mt.inInterval", {
                      interval: formatInterval(c.card.due - now),
                    })}
            </span>
            <button
              type="button"
              className="btn sm icon ghost"
              title={t("mt.openGame")}
              onClick={() => openGame(c.games[0]?.id ?? null)}
            >
              <Icon name="games" size={14} />
            </button>
            <button
              type="button"
              className="btn sm icon ghost danger"
              title={t("mt.deleteCard")}
              onClick={() => {
                deleteMistakes([c.id]);
                showToast(t("mt.deleted"), {
                  label: t("tr.undo"),
                  run: () => restoreMistakes([c]),
                });
              }}
            >
              <Icon name="trash" size={14} />
            </button>
          </div>
        ))}
    </div>
  );
}

/** Training the mistake cards. With `onDone` (a part of today's session) it hands over its score when the cards run
 *  out instead of showing its own summary. */
export function MistakeSession({
  initial,
  onExit,
  onDone,
}: {
  initial: MistakeCard[];
  onExit: () => void;
  onDone?: (score: { good: number; bad: number }) => void;
}) {
  useScrollToTop();
  useLang();
  const gradeMistake = useApp((s) => s.gradeMistake);
  const playFrom = useApp((s) => s.playFrom);
  const showToast = useApp((s) => s.showToast);
  const hasRep = useApp((s) =>
    s.data.repertoires.some((r) => r.profileId === s.data.activeProfileId),
  );
  // Each entry keeps the card it was queued with, for when the store no longer has it.
  const [queue, setQueue] = useState(
    initial.map((card) => ({ card, retry: false })),
  );
  const [index, setIndex] = useState(0);
  const cards = useMyMistakes();
  const item = queue[index];
  /** The entry's card as the store has it now (grading changes it). */
  const cardOf = (entry: (typeof queue)[number]) =>
    cards.find((c) => c.id === entry.card.id) ?? entry.card;
  const card = item && cardOf(item);
  const [pos, setPos] = useState(START_KEY);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  // threat: first say what the opponent threatens (cards of overlooked threats); checking: the engine looks at your move.
  const [phase, setPhase] = useState<
    | "intro"
    | "threat"
    | "await"
    | "checking"
    | "wrong"
    | "good"
    | "revealed"
    | "done"
  >("intro");
  const [threatOk, setThreatOk] = useState<boolean | null>(null);
  const [goodToo, setGoodToo] = useState(false);
  const checkSeq = useRef(0);
  const [graded, setGraded] = useState(false);
  const [hinted, setHinted] = useState(false);
  const [tried, setTried] = useState<string | null>(null);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [score, setScore] = useState({ good: 0, bad: 0 });
  const [saved, setSaved] = useState<SaveResult | "saving" | null>(null);
  const [flash, triggerFlash] = useFlash();
  const unsaved = useRef(false);
  const { later } = useTimers();
  useEffect(
    () => () => {
      if (unsaved.current) void saveNow();
    },
    [],
  );

  const path = useMemo(
    () => (card ? (lineFromSans(card.line) ?? []) : []),
    [card],
  );

  const showCard = useEffectEvent(
    (item: (typeof queue)[number] | undefined) => {
      if (!item) {
        setPhase("done");
        return;
      }
      const card = cardOf(item);
      setGraded(false);
      setHinted(false);
      setTried(null);
      setShapes([]);
      setThreatOk(null);
      setGoodToo(false);
      checkSeq.current++;
      const last = path.at(-1);
      setPos(last ? last.from : START_KEY);
      setLastMove(
        path.length > 1 ? uciToArrow(path[path.length - 2].uci) : null,
      );
      setPhase("intro");
      const nullKey =
        card.threat?.length && !item.retry ? nullMoveKey(card.key) : null;
      later(
        () => {
          setPos(nullKey ?? card.key);
          setLastMove(last ? uciToArrow(last.uci) : null);
          setPhase(nullKey ? "threat" : "await");
        },
        last ? 500 : 50,
      );
    },
  );
  // Keyed on the queue entry, not the card: grading changes the card in the store, while the queue only ever gains
  // new entries, so the entry changes exactly when the card to show does.
  useEffect(() => showCard(item), [item]);

  // Session finished: save right away and show the result (or hand over to the next part of today's session).
  const finish = useEffectEvent(() => {
    if (onDone) {
      if (unsaved.current) {
        unsaved.current = false;
        void saveNow();
      }
      onDone(score);
      return;
    }
    if (!unsaved.current) return;
    unsaved.current = false;
    setSaved("saving");
    let alive = true;
    saveNow().then((r) => alive && setSaved(r));
    return () => {
      alive = false;
    };
  });
  useEffect(() => {
    if (phase === "done") return finish();
  }, [phase]);

  const grade = (g: Rating.Again | Rating.Hard | Rating.Good) => {
    if (graded || !card || item.retry) return null;
    setGraded(true);
    unsaved.current = true;
    return gradeMistake(card.id, g);
  };

  const showAnswer = (): Shape[] => {
    if (!card) return [];
    const best = sanToUci(card.key, card.best[0]);
    return best
      ? [
          {
            orig: uciToArrow(best)[0],
            dest: uciToArrow(best)[1],
            brush: "engine",
          } as Shape,
        ]
      : [];
  };

  const threatArrow = (): Shape[] => {
    const nullKey = card ? nullMoveKey(card.key) : null;
    const uci =
      nullKey && card?.threat?.[0] ? sanToUci(nullKey, card.threat[0]) : null;
    return uci
      ? [
          {
            orig: uciToArrow(uci)[0],
            dest: uciToArrow(uci)[1],
            brush: "red",
          } as Shape,
        ]
      : [];
  };

  const backToPosition = (keep: Shape[] = []) => {
    if (!card) return;
    setPos(card.key);
    setLastMove(path.length ? uciToArrow(path[path.length - 1].uci) : null);
    setShapes(keep);
  };

  const accept = (san: string, alsoGood: boolean) => {
    if (!card) return;
    triggerFlash("flash-good");
    // A missed threat costs the card its "good": seeing the threat is the point of it.
    const due = grade(
      threatOk === false ? Rating.Again : hinted ? Rating.Hard : Rating.Good,
    );
    if (due !== null) {
      if (threatOk === false) {
        setScore((s) => ({ ...s, bad: s.bad + 1 }));
        setQueue((q) => [...q, { card, retry: true }]);
      } else setScore((s) => ({ ...s, good: s.good + 1 }));
    }
    setTried(san);
    setGoodToo(alsoGood);
    setPhase("good");
    setShapes(showAnswer());
  };

  const reject = () => {
    if (!card) return;
    triggerFlash("flash-bad");
    // Saw the threat but not the answer: partly right.
    if (grade(threatOk ? Rating.Hard : Rating.Again) !== null) {
      setScore((s) => ({ ...s, bad: s.bad + 1 }));
      setQueue((q) => [...q, { card, retry: true }]);
    }
    setPhase("wrong");
    later(() => backToPosition(threatOk === false ? threatArrow() : []), 800);
  };

  const onMove = (orig: string, dest: string) => {
    if (!card) return;
    if (phase === "threat") {
      const nullKey = nullMoveKey(card.key);
      const m = nullKey ? moveFromBoard(nullKey, orig, dest) : null;
      const threat = card.threat?.[0];
      if (!m || !threat) return;
      const plain = (x: string) => x.replace(/[+#]/g, "");
      const ok = plain(m.san) === plain(threat);
      setThreatOk(ok);
      setTried(m.san);
      setPos(m.to);
      setLastMove(uciToArrow(m.uci));
      triggerFlash(ok ? "flash-good" : "flash-bad");
      setPhase("intro");
      later(
        () => {
          backToPosition(threatArrow());
          setTried(null);
          setPhase("await");
        },
        ok ? 1200 : 1800,
      );
      return;
    }
    if (phase !== "await" && phase !== "wrong") return;
    const m = moveFromBoard(card.key, orig, dest);
    if (!m) return;
    setTried(m.san);
    setPos(m.to);
    setLastMove(uciToArrow(m.uci));
    setShapes([]);
    if (card.best.includes(m.san)) return accept(m.san, false);
    if (m.san === card.played) return reject();
    // Not one of the stored good moves: ask the engine whether it is good too.
    setPhase("checking");
    const seq = ++checkSeq.current;
    isGoodToo(m.to, card.side, card.bestEval)
      .then((r) => {
        if (seq !== checkSeq.current) return;
        if (r?.good) accept(m.san, true);
        else reject();
      })
      .catch(() => seq === checkSeq.current && reject());
  };

  const reveal = () => {
    if (!card) return;
    if (phase === "threat") {
      // Show the threat, then on to the move.
      setThreatOk(false);
      backToPosition(threatArrow());
      setPhase("await");
      return;
    }
    if (grade(Rating.Again) !== null) {
      setScore((s) => ({ ...s, bad: s.bad + 1 }));
      setQueue((q) => [...q, { card, retry: true }]);
    }
    const best = playSan(card.key, card.best[0]);
    if (best) {
      setPos(best.to);
      setLastMove(uciToArrow(best.uci));
    }
    setShapes(showAnswer());
    setPhase("revealed");
  };

  const hint = () => {
    if (!card || hinted || phase !== "await") return;
    setHinted(true);
    const best = sanToUci(card.key, card.best[0]);
    if (best) setShapes([sideCircle(uciToArrow(best)[0], card.side)]);
  };

  // Keys: Space or Enter for the next card, H for the hint.
  const finishedNow = phase === "good" || phase === "revealed";
  useKey(
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onButton = (e.target as HTMLElement | null)?.tagName === "BUTTON";
      if ((e.key === " " || e.key === "Enter") && finishedNow) {
        if (onButton) return;
        setIndex((i) => i + 1);
      } else if (e.key === "h" || e.key === "H") hint();
      else return;
      e.preventDefault();
    },
    [finishedNow, phase, hinted, card],
  );

  const stop = () => {
    if (unsaved.current) {
      unsaved.current = false;
      void saveNow().then((r) => showToast(saveMessage(r)));
    }
    onExit();
  };

  const playOut = () => {
    if (!card) return;
    const start = [...path];
    const best = playSan(card.key, card.best[0]);
    if (best) start.push(best);
    playFrom(start, {
      color: card.side,
      label: t("mt.playLabel", {
        card: `${moveNo(card.line.length)}${card.played} → ${card.best[0]}`,
      }),
      level: card.rating,
    });
  };

  if (phase === "done" || !card) {
    if (onDone) return null;
    return (
      <div
        style={{ maxWidth: 560, margin: "40px auto" }}
        className="card card-pad stack"
      >
        <h2>{t("tr.sessionDone")}</h2>
        <div className="stat-row">
          <div className="stat">
            <b className="tone-mine">{score.good}</b>
            <span>{t("mt.found")}</span>
          </div>
          <div className="stat">
            <b className="tone-gap">{score.bad}</b>
            <span>{t("mt.missedSoon")}</span>
          </div>
        </div>
        {saved && <SavedNote state={saved} />}
        <div className="row">
          <button type="button" className="btn primary" onClick={onExit}>
            {t("tr.back")}
          </button>
        </div>
      </div>
    );
  }

  const no = moveNo(card.line.length);
  const threat = card.threat?.[0];
  const finished = phase === "good" || phase === "revealed";
  return (
    <div className="train">
      <div className="board-area">
        <Board
          className={flash}
          position={pos}
          orientation={card.side}
          movable={
            phase === "await" || phase === "wrong"
              ? card.side
              : phase === "threat"
                ? card.side === "white"
                  ? "black"
                  : "white"
                : null
          }
          lastMove={lastMove}
          shapes={shapes}
          onMove={onMove}
        />
      </div>
      <div className="stack train-panel">
        <div className="card card-pad stack">
          <div className="row">
            <span className="big-count">{queue.length - index}</span>
            <span className="muted">{t("tr.toGo")}</span>
            <span className="spacer" />
            <span className="badge mine">
              {t("mt.foundN", { n: score.good })}
            </span>
            <span className="badge gap">
              {t("mt.missedN", { n: score.bad })}
            </span>
          </div>
          <div className="progress">
            <div
              style={{ width: `${(index / Math.max(1, queue.length)) * 100}%` }}
            />
          </div>
          <div className="small muted train-context">
            {card.games.length > 1
              ? t("mt.otherGames", {
                  label: card.games[0]?.label ?? "",
                  n: card.games.length - 1,
                })
              : card.games[0]?.label}
          </div>
          <div
            className={`feedback ${phase === "good" ? "good" : phase === "wrong" ? "bad" : "info"}`}
          >
            {phase === "threat"
              ? t("mt.threatQ", { move: `${no}${card.played}` })
              : phase === "intro" && threatOk !== null && threat
                ? t(threatOk ? "mt.threatYes" : "mt.threatNo", { threat })
                : phase === "checking"
                  ? t("mt.checking", { move: tried ?? "" })
                  : phase === "good"
                    ? `${tried}! ${
                        tried === card.best[0]
                          ? t("mt.thatIs")
                          : goodToo
                            ? t("mt.asStrong", { best: card.best[0] })
                            : t("mt.goodToo", { best: card.best[0] })
                      }`
                    : phase === "revealed"
                      ? t("mt.wasMove", { move: `${no}${card.best[0]}` })
                      : phase === "wrong"
                        ? tried === card.played
                          ? t("mt.sameAsGame")
                          : t("mt.notEnough", { move: tried ?? "" })
                        : item.retry
                          ? t("mt.onceMore", { move: card.played })
                          : threatOk !== null && threat
                            ? t("mt.dealWith", { threat })
                            : t("mt.findBetter", {
                                move: `${no}${card.played}`,
                              })}
          </div>
          <div className="row wrap">
            {!finished ? (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={hint}
                  disabled={hinted || phase !== "await"}
                >
                  <Icon name="hint" size={16} /> {t("tr.hint")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={reveal}
                  disabled={phase === "intro" || phase === "checking"}
                >
                  {t(phase === "threat" ? "mt.showThreat" : "mt.showMove")}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setIndex((i) => i + 1)}
                  ref={focusOnMount}
                >
                  {t("mt.next")} <Icon name="next" size={16} />
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={playOut}
                  title={t("mt.playOutTitle")}
                >
                  <Icon name="play" size={16} /> {t("mt.playOut")}
                </button>
              </>
            )}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={stop}>
              {t("tr.stop")}
            </button>
          </div>
          <PositionLinks
            line={path}
            positionKey={card.key}
            orientation={card.side}
            build={hasRep}
          />
          {/* The explanation comes last, so the buttons stay where they are. */}
          {finished && (
            <div className="stack" style={{ gap: 4 }}>
              <ThemeChips themes={cardThemes(card)} />
              {keyedTexts(explainCard(card)).map(({ key, text: line }) => (
                <div key={key} className="small">
                  {line}
                </div>
              ))}
              <div className="small muted">
                {t("mt.engineLine", {
                  line: `${no} ${card.answer.join(" ")}`,
                  eval: formatEval(card.bestEval),
                })}
              </div>
            </div>
          )}
        </div>
        <div className="help">
          {t("mt.help")}
          <span className="desktop-only">{t("mt.keys")}</span>
        </div>
      </div>
    </div>
  );
}
