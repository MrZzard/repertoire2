import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { moveFromBoard, uciToArrow } from "../../lib/chess/chess";
import { tokensToShapes } from "../../lib/chess/shapes";
import { playMoveSound } from "../../lib/device/sound";
import { moveNo } from "../../lib/games/analysis";
import { rich, t, useLang } from "../../lib/i18n/i18n";
import {
  findPath,
  movesAt,
  type PathStep,
  type Repertoire,
  ROOT,
  type SrsCard,
  setNote,
} from "../../lib/repertoire/repertoire";
import { useApp } from "../../lib/storage/store";
import { type SaveResult, saveNow } from "../../lib/storage/sync";
import {
  clearLeech,
  counts,
  formatInterval,
  gradeCard,
  isLeech,
  LEECH_CLEAR_STREAK,
  Rating,
  type TrainItem,
} from "../../lib/training/srs";
import { focusOnMount } from "../../lib/util/focus";
import { useKey, useScrollToTop, useTimers } from "../../lib/util/hooks";
import { Board, moveArrow, type Shape, sideCircle } from "../../ui/Board";
import { Icon } from "../../ui/Icon";
import { OpeningLabel } from "../../ui/OpeningLabel";
import { SavedNote, saveMessage } from "../../ui/SaveIndicator";
import { AuthorText, authorWords, type Words } from "./AuthorText";
import type { LearnItem } from "./learnOrder";
import { PositionLinks } from "./PositionLinks";
import { tailOf } from "./tailOf";
import { useFlash } from "./useFlash";

export interface QItem extends TrainItem {
  kind: "learn" | "review" | "test" | "retry";
  /** For a new move (`learn`): `line` replays every move from the start position before asking, `last` (or none) only
   *  the opponent's last move. */
  replay?: LearnItem["replay"];
}

/** The moves the board plays before asking for a card: every move from the start position for a new move that replays
 *  its line, else only the opponent's last move. */
function movesToReplay(item: QItem, path: PathStep[]): PathStep[] {
  return item.kind === "learn" && item.replay === "line"
    ? path
    : path.slice(-1);
}

export interface SessionScore {
  good: number;
  bad: number;
}

/** A card review. With `onDone` (a part of today's session) it hands over its score when the cards run out instead of
 *  showing its own summary. */
export function ReviewSession({
  rep,
  initial,
  onExit,
  onDone,
  practice = false,
}: {
  rep: Repertoire;
  initial: QItem[];
  practice?: boolean;
  onExit: () => void;
  onDone?: (score: SessionScore) => void;
}) {
  useScrollToTop();
  useLang();
  const updateRep = useApp((s) => s.updateRep);
  const showToast = useApp((s) => s.showToast);
  const [saved, setSaved] = useState<SaveResult | "saving" | null>(null);
  // Autosave: cards are stored as you answer them, but the upload to Google Drive waits for the end of the session.
  const unsaved = useRef(false);
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [pos, setPos] = useState(ROOT);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [phase, setPhase] = useState<
    "intro" | "await" | "also" | "good" | "bad" | "done"
  >("intro");
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [mistake, setMistake] = useState(false);
  // After a mistake you play the move with the arrow, then once more from memory: the card goes on only when you
  // find it yourself (and it comes back once more at the end of the session).
  const [redo, setRedo] = useState(false);
  const [hinted, setHinted] = useState(false);
  const [message, setMessage] = useState<React.ReactNode>(null);
  const [score, setScore] = useState({ good: 0, bad: 0 });
  // Waiting for Continue (no longer used after a mistake: the card is played again from memory instead).
  const [waiting, setWaiting] = useState(false);
  // What the author wrote at the card you just found: it goes along to the next card until you answer that one, so
  // there is time to read it without a stop.
  const [carried, setCarried] = useState<Words[] | null>(null);
  // What the author wrote around the current card, shown under the buttons (so the buttons never move).
  const [words, setWords] = useState<(Words | undefined)[]>([]);
  // Missed this card often: the number of times, to offer another way than more reviews.
  const [leech, setLeech] = useState(0);
  // Looking back through the line with the arrow keys: the ply shown, or null for the position of the card.
  const [peek, setPeek] = useState<number | null>(null);
  const [flash, triggerFlash] = useFlash();
  const { later } = useTimers();

  const item = queue[index];
  const path = useMemo(
    () => (item ? (findPath(rep, item.from) ?? []) : []),
    [item, rep],
  );
  // While a new move is being taught, the author's arrows and circles for this position are shown too.
  const teaching = item?.kind === "learn" && phase === "await";
  const taught = rep.shapes?.[item?.from ?? ""];
  const drawn = useMemo(
    () => (teaching ? (tokensToShapes(taught) as Shape[]) : undefined),
    [teaching, taught],
  );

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

  // Left mid-session (Stop, or another screen): save what has been answered so far.
  useEffect(
    () => () => {
      if (unsaved.current) void saveNow();
    },
    [],
  );

  const stop = () => {
    if (unsaved.current) {
      unsaved.current = false;
      void saveNow().then((r) => showToast(saveMessage(r)));
    }
    onExit();
  };

  // Set up the position for the current item: show the line, then play the opponent's last move. A new move that does
  // not go on from the one before plays its whole line from the start position instead, one move every 450 ms.
  const showCard = useEffectEvent((item: QItem | undefined) => {
    if (!item) {
      setPhase("done");
      return;
    }
    setMistake(false);
    setRedo(false);
    setHinted(false);
    setWaiting(false);
    setPeek(null);
    setLeech(0);
    setMessage(null);
    setWords([]);
    setShapes([]);
    const shown = movesToReplay(item, path);
    const before = path.at(-shown.length - 1);
    setPos(shown[0]?.from ?? item.from);
    setLastMove(before ? uciToArrow(before.uci) : null);
    setPhase("intro");
    const ask = () => {
      setPhase("await");
      if (item.kind === "learn") {
        // A new move comes with everything the author wrote around it: on the opponent's move, the position and yours.
        const w = authorWords(rep, item, path);
        setShapes([moveArrow(item.uci, rep.side)]);
        setMessage(rich("tr.newMove", { san: item.san }));
        setWords([w.theirs, w.note, w.mine]);
      }
    };
    if (!shown.length) later(ask, 50);
    for (const [i, step] of shown.entries())
      later(
        () => {
          setPos(step.to);
          setLastMove(uciToArrow(step.uci));
          playMoveSound(step);
          if (i === shown.length - 1) ask();
        },
        450 * (i + 1),
      );
  });
  // The queue only ever gains new entries, so the entry itself changes exactly when the card to show does.
  useEffect(() => showCard(item), [item]);

  const grade = (g: Rating.Again | Rating.Hard | Rating.Good) => {
    unsaved.current = true;
    let due = 0;
    updateRep(
      rep.id,
      (r) => {
        const card = r.cards[item.id];
        if (!card) return r;
        const next = gradeCard(card, g);
        due = next.due;
        return { ...r, cards: { ...r.cards, [item.id]: next } };
      },
      "training",
      { undoable: false },
    );
    return due;
  };

  const next = () => setIndex((i) => i + 1);
  /** Changes one card outside a review (the frequent-mistakes count). */
  const setCard = (id: string, fn: (c: SrsCard) => SrsCard) =>
    updateRep(
      rep.id,
      (r) =>
        r.cards[id]
          ? { ...r, cards: { ...r.cards, [id]: fn(r.cards[id]) } }
          : r,
      "frequent mistakes",
      { undoable: false },
    );
  const proceed = () => {
    setWaiting(false);
    next();
  };

  // The position of the card, back on the board (after a wrong move, or another move of yours).
  const backToCard = (shapes: Shape[] = []) => {
    setPos(item.from);
    setLastMove(path.length ? uciToArrow(path[path.length - 1].uci) : null);
    setShapes(shapes);
    setPhase("await");
  };

  const onMove = (orig: string, dest: string) => {
    if (phase !== "await" || !item || peek !== null) return;
    const m = moveFromBoard(pos, orig, dest);
    if (!m) return;
    const mine = movesAt(rep, item.from);
    playMoveSound(m);
    setPos(m.to);
    setLastMove(uciToArrow(m.uci));
    setCarried(null);
    if (m.uci !== item.uci && mine.some((x) => x.uci === m.uci)) {
      // Another move of yours: not wrong, but this card asks for its own move, so it stays open.
      setPhase("also");
      setMessage(
        rich(mine.length > 2 ? "tv.alsoAnother" : "tv.alsoOther", {
          san: m.san,
        }),
      );
      const keep = shapes;
      later(() => backToCard(keep), 1100);
      return;
    }
    if (m.uci === item.uci && mistake && !redo) {
      // Played with the arrow: now once more, from memory.
      triggerFlash("flash-good");
      setShapes([]);
      setPhase("good");
      setRedo(true);
      setMessage(t("tr.onceMoreNoArrow"));
      later(() => backToCard([]), 900);
      return;
    }
    if (m.uci === item.uci) {
      triggerFlash("flash-good");
      setShapes([]);
      setPhase("good");
      let info: React.ReactNode = null;
      if (item.kind === "learn") {
        setQueue((q) => [...q, { ...item, kind: "test" }]);
        info = t("tv.remember");
      } else if (item.kind === "retry") {
        info = t("tv.wellDone");
      } else if (mistake) {
        info = t("tv.goodComesBack");
      } else {
        setScore((s) => ({ ...s, good: s.good + 1 }));
        if (practice) {
          info = t("tv.correct");
          // Frequent mistakes: count the right answers in a row; after three, offer to take it off the list.
          const card = useApp
            .getState()
            .data.repertoires.find((r) => r.id === rep.id)?.cards[item.id];
          if (card && isLeech(card) && !hinted) {
            const streak = (card.leechStreak ?? 0) + 1;
            setCard(item.id, (c) => ({ ...c, leechStreak: streak }));
            if (streak >= LEECH_CLEAR_STREAK) {
              const id = item.id;
              setMessage(
                <div className="stack" style={{ gap: 8 }}>
                  <span>{rich("tv.streak", { n: streak })}</span>
                  <div className="row wrap">
                    <button
                      type="button"
                      className="btn sm primary"
                      onClick={() => {
                        setCard(id, (c) => clearLeech(c));
                        showToast(t("tv.removed"));
                        next();
                      }}
                    >
                      {t("tv.yesRemove")}
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        setCard(id, (c) => ({ ...c, leechStreak: 0 }));
                        next();
                      }}
                    >
                      {t("tv.keepPractising")}
                    </button>
                  </div>
                </div>,
              );
              setWords([]);
              return;
            }
            info = t("tv.streakOf", { n: streak, of: LEECH_CLEAR_STREAK });
          }
        } else {
          const due = grade(hinted ? Rating.Hard : Rating.Good);
          info = t("tv.nextReview", {
            interval: formatInterval(due - Date.now()),
          });
        }
      }
      const w = authorWords(rep, item, path);
      setMessage(info);
      setWords([w.note, w.mine]);
      // Found it: on to the next card, taking the author's words along (a new move showed them already); after a
      // mistake a little later, to read what it says.
      const words =
        item.kind === "learn"
          ? []
          : [w.note, w.mine].filter((x): x is Words => !!x);
      if (words.length) setCarried(words);
      later(next, mistake ? 1300 : 700);
    } else {
      triggerFlash("flash-bad");
      setPhase("bad");
      if (!mistake && (item.kind === "review" || item.kind === "test")) {
        if (!practice) grade(Rating.Again);
        else
          setCard(item.id, (c) =>
            c.leechStreak ? { ...c, leechStreak: 0 } : c,
          );
        setScore((s) => ({ ...s, bad: s.bad + 1 }));
        setQueue((q) => [...q, { ...item, kind: "retry" }]);
        const card = useApp
          .getState()
          .data.repertoires.find((r) => r.id === rep.id)?.cards[item.id];
        if (card && isLeech(card)) setLeech(card.lapses);
      }
      setMistake(true);
      setRedo(false);
      setMessage(rich("tr.notRep", { san: item.san }));
      later(() => backToCard([moveArrow(item.uci, rep.side)]), 650);
    }
  };

  const canHint =
    phase === "await" &&
    peek === null &&
    item?.kind !== "learn" &&
    !hinted &&
    !mistake;
  const hint = () => {
    if (!item || !canHint) return;
    setHinted(true);
    setShapes([sideCircle(uciToArrow(item.uci)[0], rep.side)]);
  };

  // Keys: Space or Enter goes on, H gives the hint, ← and → look back through the line and return.
  useKey(
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onButton = (e.target as HTMLElement | null)?.tagName === "BUTTON";
      if ((e.key === " " || e.key === "Enter") && waiting) {
        if (onButton) return;
        proceed();
      } else if (e.key === "h" || e.key === "H") hint();
      else if (e.key === "ArrowLeft" && phase === "await" && path.length)
        setPeek((p) => Math.max(0, (p ?? path.length) - 1));
      else if (e.key === "ArrowRight" && peek !== null)
        setPeek(peek + 1 >= path.length ? null : peek + 1);
      else return;
      e.preventDefault();
    },
    [waiting, phase, peek, path, canHint, item],
  );

  if (phase === "done" || !item) {
    if (onDone) return null;
    const c = counts(rep);
    return (
      <div
        style={{ maxWidth: 560, margin: "40px auto" }}
        className="card card-pad stack"
      >
        <h2>{t("tr.sessionDone")}</h2>
        <div className="stat-row">
          <div className="stat">
            <b className="tone-mine">{score.good}</b>
            <span>{t("tr.rightFirst")}</span>
          </div>
          <div className="stat">
            <b className="tone-gap">{score.bad}</b>
            <span>{t("tr.wrongSoon")}</span>
          </div>
          <div className="stat">
            <b>{c.due}</b>
            <span>{t("tr.stillDue")}</span>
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

  const peeking = peek !== null;
  return (
    <div className="train">
      <div className="board-area">
        <Board
          className={flash}
          position={peeking ? (peek ? path[peek - 1].to : path[0].from) : pos}
          orientation={rep.side}
          movable={phase === "await" && !peeking ? rep.side : null}
          lastMove={
            peeking ? (peek ? uciToArrow(path[peek - 1].uci) : null) : lastMove
          }
          shapes={peeking ? [] : shapes}
          drawn={peeking ? undefined : drawn}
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
              {t("tr.right", { n: score.good })}
            </span>
            <span className="badge gap">{t("tr.wrong", { n: score.bad })}</span>
          </div>
          <div className="progress">
            <div
              style={{ width: `${(index / Math.max(1, queue.length)) * 100}%` }}
            />
          </div>
          <div className="small muted train-context">
            {tailOf(path.map((p) => p.san)) || t("tr.start")}
          </div>
          <OpeningLabel keys={path.map((p) => p.to)} reserve />
          <div
            className={`feedback ${phase === "good" ? "good" : phase === "bad" || (mistake && phase !== "also") ? "bad" : "info"}`}
          >
            {peeking
              ? t("tv.lookingBack", {
                  move: peek
                    ? `${moveNo(path[peek - 1].ply)}${path[peek - 1].san}`
                    : t("tv.theStart"),
                })
              : (message ??
                t(item.kind === "retry" ? "tv.onceMoreQ" : "tv.whatQ"))}
          </div>
          <div className="row">
            {waiting ? (
              <button type="button" className="btn primary" onClick={proceed}>
                {t("tr.continue")} <Icon name="next" size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={hint}
                disabled={!canHint}
              >
                <Icon name="hint" size={16} /> {t("tr.hint")}
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={stop}>
              {t("tr.stop")}
            </button>
          </div>
          <PositionLinks
            line={path}
            positionKey={item.from}
            orientation={rep.side}
          />
          {/* Everything that varies in length comes last, so nothing above it moves. */}
          {leech > 0 && !peeking && (
            <LeechHelp rep={rep} item={item} path={path} lapses={leech} />
          )}
          {!peeking && <AuthorText words={words} />}
          {carried && !peeking && phase !== "good" && (
            <div className="carried">
              <span className="small faint">{t("tr.fromLast")}</span>
              <AuthorText words={carried} />
            </div>
          )}
        </div>
        <div className="help">
          {t(practice ? "tv.helpPractice" : "tv.helpGrades")}
          {t("tv.help")}
          <span className="desktop-only">{t("tv.keys")}</span>
        </div>
      </div>
    </div>
  );
}

/** A card you keep missing: three other ways than more of the same reviews. */
function LeechHelp({
  rep,
  item,
  path,
  lapses,
}: {
  rep: Repertoire;
  item: TrainItem;
  path: PathStep[];
  lapses: number;
}) {
  useLang();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState(rep.notes[item.from] ?? "");
  const [saved, setSaved] = useState(false);
  const { openLine, playFrom, updateRep } = useApp.getState();
  const save = () => {
    updateRep(rep.id, (r) => setNote(r, item.from, text), t("undo.note"));
    setSaved(true);
    setWriting(false);
  };
  return (
    <div className="notice small stack leech" style={{ gap: 8 }}>
      <div>{rich("tv.leechMissed", { san: item.san, n: lapses })}</div>
      {writing ? (
        <div className="stack" style={{ gap: 6 }}>
          <textarea
            className="input"
            rows={3}
            ref={focusOnMount}
            value={text}
            placeholder={t("tv.notePlaceholder", { san: item.san })}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn sm primary" onClick={save}>
              {t("tv.saveNote")}
            </button>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setWriting(false)}
            >
              {t("tr.cancel")}
            </button>
          </div>
        </div>
      ) : (
        <div className="row wrap" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn sm"
            onClick={() => setWriting(true)}
            title={t("tv.noteTitle")}
          >
            <Icon name="comment" size={14} />{" "}
            {t(
              saved
                ? "tv.noteSaved"
                : rep.notes[item.from]
                  ? "tv.editNote"
                  : "tv.addNote",
            )}
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() =>
              playFrom(path, {
                color: rep.side,
                label: t("tv.playLabel", { san: item.san }),
              })
            }
            title={t("tv.playVsMaiaTitle")}
          >
            <Icon name="play" size={14} /> {t("tv.playVsMaia")}
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => openLine(path)}
            title={t("tv.simplifyTitle")}
          >
            <Icon name="board" size={14} /> {t("tv.simplify")}
          </button>
        </div>
      )}
    </div>
  );
}
