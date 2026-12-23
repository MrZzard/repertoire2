import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { lineFromSans, moveFromBoard, uciToArrow } from "../../lib/chess/chess";
import { playMoveSound } from "../../lib/device/sound";
import { moveNo } from "../../lib/games/analysis";
import { rich, t, useLang } from "../../lib/i18n/i18n";
import {
  edgeId,
  inTrainDepth,
  movesAt,
  myEdgesInOrder,
  type PathStep,
  type Repertoire,
  ROOT,
} from "../../lib/repertoire/repertoire";
import { useApp } from "../../lib/storage/store";
import { type SaveResult, saveNow } from "../../lib/storage/sync";
import {
  counts,
  gradeCard,
  Rating,
  State,
  type TrainItem,
} from "../../lib/training/srs";
import { useKey, useScrollToTop, useTimers } from "../../lib/util/hooks";
import { Board, moveArrow, type Shape, sideCircle } from "../../ui/Board";
import { Icon } from "../../ui/Icon";
import { OpeningLabel } from "../../ui/OpeningLabel";
import { SavedNote, saveMessage } from "../../ui/SaveIndicator";
import { AuthorText } from "./AuthorText";
import { type PlannedMove, planGivenLine, planLine } from "./linePlan";
import { PositionLinks } from "./PositionLinks";
import { tailOf } from "./tailOf";
import { useFlash } from "./useFlash";

/**
 * Review in whole lines: you play every one of your moves of a line, from the start (or the branch you train), and
 * the opponent's moves are played for you. The moves that are due (or new) are graded as in the card review; a move
 * that is not due only counts when you get it wrong. New moves are shown first; their lines come back at the end of
 * the session without help, and that is when they are graded. With `line`, that line is the only one played.
 */
export function LineReviewSession({
  rep,
  items,
  start,
  line,
  onExit,
  onDone,
}: {
  rep: Repertoire;
  items: TrainItem[];
  start: PathStep[];
  /** The one line to play, holding every item (Learn new moves); without it, lines are chosen to cover the items. */
  line?: PlannedMove[];
  onExit: () => void;
  /** Part of today's session: hand over the score when done instead of showing a summary. */
  onDone?: (score: { good: number; bad: number }) => void;
}) {
  useScrollToTop();
  useLang();
  const updateRep = useApp((s) => s.updateRep);
  const showToast = useApp((s) => s.showToast);
  const startKey = start.at(-1)?.to ?? ROOT;
  const startMove = start.at(-1);
  const newIds = useMemo(
    () => new Set(items.filter((i) => i.isNew).map((i) => i.id)),
    [items],
  );

  const targets = useRef(new Set(items.map((i) => i.id)));
  const taught = useRef(new Set<string>());
  // 'retry': at the end, the lines of the moves you missed, once more (ungraded).
  const pass = useRef<"first" | "test" | "retry">("first");
  const missedIds = useRef(new Set<string>());
  const lineTargets = useRef(new Set<string>());
  const unsaved = useRef(false);

  const [plan, setPlan] = useState<PlannedMove[] | null>(null);
  const [lineNo, setLineNo] = useState(0);
  const [i, setI] = useState(0);
  const [pos, setPos] = useState(startKey);
  const [lastMove, setLastMove] = useState<[string, string] | null>(
    startMove ? uciToArrow(startMove.uci) : null,
  );
  const [phase, setPhase] = useState<"auto" | "await" | "between" | "done">(
    "auto",
  );
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [message, setMessage] = useState<React.ReactNode>(null);
  // The comment on the move you just played.
  const [said, setSaid] = useState<{ label: string; text: string } | null>(
    null,
  );
  // What the author wrote around a move being taught.
  const [teachWords, setTeachWords] = useState<
    ({ label: string; text: string } | undefined)[]
  >([]);
  const [missed, setMissed] = useState(false);
  // After a mistake you play the move with the arrow, then once more from memory before the line goes on.
  const [redo, setRedo] = useState(false);
  const [hinted, setHinted] = useState(false);
  const [score, setScore] = useState({ lines: 0, good: 0, bad: 0 });
  const [saved, setSaved] = useState<SaveResult | "saving" | null>(null);
  const [flash, triggerFlash] = useFlash();
  const { later } = useTimers();

  // Left mid-session: save what has been answered so far.
  useEffect(
    () => () => {
      if (unsaved.current) void saveNow();
    },
    [],
  );

  const nextLine = () => {
    const opts = {
      start: startKey,
      order: myEdgesInOrder(rep).map((e) => edgeId(e.from, e.uci)),
      inDepth: inTrainDepth(
        useApp.getState().data.repertoires.find((r) => r.id === rep.id) ?? rep,
      ),
    };
    const plan = () =>
      line
        ? planGivenLine(line, targets.current)
        : planLine(rep, { ...opts, targets: targets.current });
    let next = plan();
    if (!next && pass.current === "first" && taught.current.size) {
      // The new moves once more, now without help: this time they count.
      pass.current = "test";
      targets.current = new Set(taught.current);
      next = plan();
    }
    if (!next && pass.current !== "retry" && missedIds.current.size) {
      // The moves you missed, once more at the end.
      pass.current = "retry";
      targets.current = new Set(missedIds.current);
      next = plan();
    }
    if (!next) {
      setPhase("done");
      setPlan(null);
      return;
    }
    lineTargets.current = next.covers;
    setPlan(next.moves);
    setI(0);
    setPos(startKey);
    setLastMove(startMove ? uciToArrow(startMove.uci) : null);
    setShapes([]);
    setSaid(null);
    setMessage(
      pass.current === "test"
        ? t("lr.newOnce")
        : pass.current === "retry"
          ? t("lr.missedOnce")
          : null,
    );
    setLineNo((n) => n + 1);
  };

  const firstLine = useEffectEvent(nextLine);
  useEffect(() => {
    firstLine();
  }, []);

  const current = plan?.[i];
  const teaching =
    !!current &&
    pass.current === "first" &&
    lineTargets.current.has(current.id) &&
    newIds.has(current.id);

  // Each step of the line: the opponent's moves (and yours that you have not learned yet) are played for you.
  const step = useEffectEvent((plan: PlannedMove[], i: number) => {
    setMissed(false);
    setRedo(false);
    setHinted(false);
    if (i >= plan.length) {
      setPhase("between");
      setScore((s) => ({ ...s, lines: s.lines + 1 }));
      setMessage(t("lr.lineDone"));
      later(nextLine, 900);
      return;
    }
    const m = plan[i];
    const card = rep.cards[m.id];
    const target = lineTargets.current.has(m.id);
    // A new move outside this session is played for you; one you were shown earlier in the session you play (ungraded).
    if (
      !m.mine ||
      (card?.state === State.New && !target && !taught.current.has(m.id))
    ) {
      setPhase("auto");
      if (m.mine) setMessage(t("lr.notLearned", { san: m.san }));
      later(
        () => {
          setPos(m.to);
          setLastMove(uciToArrow(m.uci));
          playMoveSound(m);
          setI((x) => x + 1);
        },
        m.mine ? 900 : 450,
      );
      return;
    }
    setPhase("await");
    if (teaching) {
      // With everything the author wrote around it: on the opponent's move, the position and yours.
      const prev = i > 0 ? plan[i - 1] : startMove;
      const theirs = prev
        ? movesAt(rep, prev.from)
            .find((x) => x.uci === prev.uci)
            ?.comment?.trim()
        : undefined;
      const note = rep.notes[m.from]?.trim();
      const mine = movesAt(rep, m.from)
        .find((x) => x.uci === m.uci)
        ?.comment?.trim();
      const ply = start.length + i;
      setShapes([moveArrow(m.uci, rep.side)]);
      setMessage(rich("tr.newMove", { san: m.san }));
      setTeachWords([
        theirs && prev
          ? { label: `${moveNo(ply - 1)}${prev.san}`, text: theirs }
          : undefined,
        note ? { label: t("tr.note"), text: note } : undefined,
        mine ? { label: `${moveNo(ply)}${m.san}`, text: mine } : undefined,
      ]);
    } else setShapes([]);
  });
  // A new line is a new plan, so the plan and the step in it say when to go on.
  useEffect(() => {
    if (plan) step(plan, i);
  }, [plan, i]);

  const grade = (id: string, g: Rating.Again | Rating.Hard | Rating.Good) => {
    unsaved.current = true;
    updateRep(
      rep.id,
      (r) =>
        r.cards[id]
          ? { ...r, cards: { ...r.cards, [id]: gradeCard(r.cards[id], g) } }
          : r,
      "training",
      { undoable: false },
    );
  };

  const onMove = (orig: string, dest: string) => {
    if (phase !== "await" || !current) return;
    const m = moveFromBoard(pos, orig, dest);
    if (!m) return;
    const target = lineTargets.current.has(current.id);
    const card = rep.cards[current.id];
    playMoveSound(m);
    if (
      m.uci !== current.uci &&
      movesAt(rep, pos).some((x) => x.uci === m.uci)
    ) {
      // Another move of yours: not wrong, but this line asks for the other one, which stays open.
      setPhase("auto");
      setPos(m.to);
      setLastMove(uciToArrow(m.uci));
      setMessage(rich("lr.alsoYours", { san: m.san }));
      const keep = shapes;
      later(() => {
        setPos(current.from);
        setLastMove(
          i > 0 && plan
            ? uciToArrow(plan[i - 1].uci)
            : startMove
              ? uciToArrow(startMove.uci)
              : null,
        );
        setShapes(keep);
        setPhase("await");
      }, 1100);
      return;
    }
    if (m.uci === current.uci && missed && !redo) {
      // Played with the arrow: now once more, from memory.
      triggerFlash("flash-good");
      setRedo(true);
      setPhase("auto");
      setShapes([]);
      setPos(m.to);
      setLastMove(uciToArrow(m.uci));
      setMessage(t("tr.onceMoreNoArrow"));
      later(() => {
        setPos(current.from);
        setLastMove(
          i > 0 && plan
            ? uciToArrow(plan[i - 1].uci)
            : startMove
              ? uciToArrow(startMove.uci)
              : null,
        );
        setPhase("await");
      }, 900);
      return;
    }
    if (m.uci === current.uci) {
      triggerFlash("flash-good");
      if (teaching) taught.current.add(current.id);
      else if (target && !missed && pass.current !== "retry") {
        grade(current.id, hinted ? Rating.Hard : Rating.Good);
        setScore((s) => ({ ...s, good: s.good + 1 }));
      }
      setShapes([]);
      // The comment on your move stays in view while the line goes on, until your next move.
      const said = movesAt(rep, pos)
        .find((x) => x.uci === m.uci)
        ?.comment?.trim();
      setSaid(
        said
          ? { label: `${moveNo(start.length + i)}${m.san}`, text: said }
          : null,
      );
      setMessage(null);
      setPos(current.to);
      setLastMove(uciToArrow(current.uci));
      setI((x) => x + 1);
      return;
    }
    triggerFlash("flash-bad");
    if (pass.current !== "retry") missedIds.current.add(current.id);
    setRedo(false);
    if (
      !missed &&
      !teaching &&
      pass.current !== "retry" &&
      (target || (card && card.state !== State.New))
    ) {
      // Due: graded as forgotten. Not due: a mistake still counts, so it comes back soon.
      grade(current.id, Rating.Again);
      setScore((s) => ({ ...s, bad: s.bad + 1 }));
    }
    setMissed(true);
    setSaid(null);
    setPhase("auto");
    setPos(m.to);
    setLastMove(uciToArrow(m.uci));
    setMessage(rich("tr.notRep", { san: current.san }));
    later(() => {
      setPos(current.from);
      setLastMove(
        i > 0 && plan
          ? uciToArrow(plan[i - 1].uci)
          : startMove
            ? uciToArrow(startMove.uci)
            : null,
      );
      setShapes([moveArrow(current.uci, rep.side)]);
      setPhase("await");
    }, 650);
  };

  const canHint =
    !!current && phase === "await" && !teaching && !hinted && !missed;
  const hint = () => {
    if (!current || !canHint) return;
    setHinted(true);
    setShapes([sideCircle(uciToArrow(current.uci)[0], rep.side)]);
  };
  useKey(
    (e) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.key !== "h" && e.key !== "H")
      )
        return;
      hint();
      e.preventDefault();
    },
    [canHint, current],
  );

  // Session finished: save right away and show the result (or hand over to the next part of today's session).
  const finish = useEffectEvent(() => {
    if (onDone) {
      if (unsaved.current) {
        unsaved.current = false;
        void saveNow();
      }
      onDone({ good: score.good, bad: score.bad });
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

  const stop = () => {
    if (unsaved.current) {
      unsaved.current = false;
      void saveNow().then((r) => showToast(saveMessage(r)));
    }
    onExit();
  };

  if (phase === "done") {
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
            <b>{score.lines}</b>
            <span>{t("lr.lines", { n: score.lines })}</span>
          </div>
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

  const played = [
    ...start.map((s) => s.san),
    ...(plan ?? []).slice(0, i).map((m) => m.san),
  ];
  const left =
    targets.current.size +
    [...lineTargets.current].filter(
      (id) => !plan?.slice(0, i).some((m) => m.id === id),
    ).length;
  return (
    <div className="train">
      <div className="board-area">
        <Board
          className={flash}
          position={pos}
          orientation={rep.side}
          movable={phase === "await" ? rep.side : null}
          lastMove={lastMove}
          shapes={shapes}
          onMove={onMove}
        />
      </div>
      <div className="stack train-panel">
        <div className="card card-pad stack">
          <div className="row">
            <span className="big-count">{left}</span>
            <span className="muted">{t("lr.toReview")}</span>
            <span className="spacer" />
            {/* The one line given comes back as the same line, so its number would say nothing. */}
            {!line && (
              <span className="badge">{t("lr.lineNo", { n: lineNo })}</span>
            )}
            <span className="badge mine">
              {t("tr.right", { n: score.good })}
            </span>
            <span className="badge gap">{t("tr.wrong", { n: score.bad })}</span>
          </div>
          <div className="small muted train-context">
            {tailOf(played) || t("tr.start")}
          </div>
          <OpeningLabel
            keys={(lineFromSans(played) ?? []).map((m) => m.to)}
            reserve
          />
          <div className={`feedback ${missed ? "bad" : "info"}`}>
            {message ?? t(phase === "await" ? "tr.yourMove" : "lr.thinking")}
          </div>
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={hint}
              disabled={!canHint}
            >
              <Icon name="hint" size={16} /> {t("tr.hint")}
            </button>
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={stop}>
              {t("tr.stop")}
            </button>
          </div>
          <PositionLinks
            line={lineFromSans(played) ?? []}
            positionKey={pos}
            orientation={rep.side}
          />
          {/* Comments come last, so nothing above them moves. */}
          {teaching ? (
            <AuthorText words={teachWords} />
          ) : (
            said && <AuthorText words={[said]} />
          )}
        </div>
        <div className="help">
          {t("lr.help")}
          <span className="desktop-only">{t("lr.key")}</span>
        </div>
      </div>
    </div>
  );
}
