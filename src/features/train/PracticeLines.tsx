import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { lineFromSans, moveFromBoard, uciToArrow } from "../../lib/chess/chess";
import { playMoveSound } from "../../lib/device/sound";
import { moveNo } from "../../lib/games/analysis";
import { gamesOf, useGames } from "../../lib/games/gamesStore";
import { rich, t, useLang } from "../../lib/i18n/i18n";
import { loadShareOf } from "../../lib/repertoire/lineShares";
import {
  type PracticeLine,
  practiceLines,
} from "../../lib/repertoire/practiceLines";
import {
  isMine,
  movesAt,
  type PathStep,
  type Repertoire,
  ROOT,
} from "../../lib/repertoire/repertoire";
import { activeProfile, useApp } from "../../lib/storage/store";
import { useKey, useScrollToTop, useTimers } from "../../lib/util/hooks";
import { Board, moveArrow, type Shape } from "../../ui/Board";
import { OpeningLabel } from "../../ui/OpeningLabel";
import { AuthorText } from "./AuthorText";
import { PositionLinks } from "./PositionLinks";
import { tailOf } from "./tailOf";
import { useFlash } from "./useFlash";

interface Words {
  label: string;
  text: string;
}

const pct = (x: number) =>
  x >= 0.1
    ? `${Math.round(x * 100)}%`
    : x >= 0.01
      ? `${(x * 100).toFixed(1)}%`
      : "<1%";

/**
 * Practice whole lines: every line of the repertoire (or of the branch you train from), each to its end and past the
 * training depth, the most played first (see practiceLines). Nothing is graded: the cards keep their schedule.
 */
export function PracticeSession({
  rep,
  start,
  onExit,
}: {
  rep: Repertoire;
  start: PathStep[];
  onExit: () => void;
}) {
  useScrollToTop();
  useLang();
  const profile = useApp(activeProfile);
  const gamesData = useGames((s) => s.data);
  const startKey = start.at(-1)?.to ?? ROOT;
  const startSans = start.map((s) => s.san);
  const [lines, setLines] = useState<PracticeLine[] | null>(null);
  const [index, setIndex] = useState(0);
  const [k, setK] = useState(0);
  const [shown, setShown] = useState(startKey);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [message, setMessage] = useState<React.ReactNode>(null);
  // The author's words: on your last move (in view until your next one), and on the opponent's move and its position.
  const [mine, setMine] = useState<Words[]>([]);
  const [theirs, setTheirs] = useState<Words[]>([]);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ lines: 0, good: 0, bad: 0 });
  // A line with a mistake comes again until you play it through without one (or go on with Next line).
  const [missed, setMissed] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [flash, triggerFlash] = useFlash();
  const { later, clear: clearTimers } = useTimers();

  // The lines, once: how often each is met comes from the Lichess database as far as this device looked positions up
  // (as the Tree's line thickness), otherwise from your own games.
  const findLines = useEffectEvent(async () => {
    const filters = {
      ratings: profile?.ratings ?? [],
      speeds: profile?.speeds ?? [],
    };
    const shareOf = await loadShareOf(
      rep,
      filters,
      gamesOf(gamesData, rep.profileId),
    );
    return practiceLines(rep, startKey, shareOf);
  });
  useEffect(() => {
    let alive = true;
    findLines().then((found) => alive && setLines(found));
    return () => {
      alive = false;
    };
  }, []);

  const line = lines?.[index];
  const steps = line?.steps ?? [];
  const pos = k ? steps[k - 1].to : startKey;
  const played = steps.slice(0, k);
  const next = steps[k];

  const goTo = (i: number) => {
    clearTimers();
    setAttempt((a) => (i === index ? a + 1 : 1));
    setMissed(false);
    setIndex(i);
    setK(0);
    setShown(startKey);
    setShapes([]);
    setMessage(null);
    setTheirs([]);
    setBusy(false);
  };

  // The opponent plays the line's move; at the end of a line, on to the next one — or the same one again after a mistake.
  const playOn = useEffectEvent((line: PracticeLine, k: number) => {
    const steps = line.steps;
    const next = steps[k];
    if (k === steps.length) {
      setBusy(true);
      if (missed) {
        setMessage(t("pl.endAgain"));
        later(() => goTo(index), 1600);
        return;
      }
      setMessage(
        line.via !== undefined
          ? t("pl.endVia", {
              move: `${moveNo(start.length + line.via)}${steps[line.via].san}`,
            })
          : t("pl.end"),
      );
      setStats((s) => ({ ...s, lines: s.lines + 1 }));
      later(() => goTo(index + 1), 1400);
      return;
    }
    if (isMine(rep, next.from)) return;
    setBusy(true);
    const timer = setTimeout(
      () => {
        playMoveSound(next);
        setShown(next.to);
        setK(k + 1);
        setBusy(false);
        const said = next.comment?.trim();
        const note = rep.notes[next.to]?.trim();
        setTheirs([
          ...(said
            ? [{ label: `${moveNo(start.length + k)}${next.san}`, text: said }]
            : []),
          ...(note ? [{ label: t("tr.note"), text: note }] : []),
        ]);
      },
      k === 0 ? 700 : 450,
    );
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (line) return playOn(line, k);
  }, [line, k]);

  const onMove = (orig: string, dest: string) => {
    if (!next) return;
    const m = moveFromBoard(pos, orig, dest);
    if (!m) return;
    playMoveSound(m);
    if (m.uci === next.uci) {
      triggerFlash("flash-good");
      setShapes([]);
      setMessage(null);
      setStats((s) => ({ ...s, good: s.good + 1 }));
      setShown(next.to);
      setK(k + 1);
      const text = next.comment?.trim();
      setMine(
        text ? [{ label: `${moveNo(start.length + k)}${next.san}`, text }] : [],
      );
      setTheirs([]);
      return;
    }
    const other = movesAt(rep, pos).some((x) => x.uci === m.uci);
    if (!other) {
      triggerFlash("flash-bad");
      setStats((s) => ({ ...s, bad: s.bad + 1 }));
      setMissed(true);
    }
    setShown(m.to);
    setBusy(true);
    setMessage(rich(other ? "pl.alsoYours" : "pl.repPlays", { san: next.san }));
    later(() => {
      setShown(pos);
      setBusy(false);
      setShapes([moveArrow(next.uci, rep.side)]);
    }, 650);
  };

  useKey(
    (e) => {
      if (
        e.key.toLowerCase() === "n" &&
        !e.ctrlKey &&
        !e.metaKey &&
        lines &&
        index < lines.length
      )
        goTo(index + 1);
    },
    [lines, index],
  );

  const header = (
    <div className="row">
      <h2>{t("pl.title")}</h2>
      <span className="spacer" />
      <span className="badge mine">{t("tr.right", { n: stats.good })}</span>
      <span className="badge gap">{t("tr.wrong", { n: stats.bad })}</span>
    </div>
  );

  const unknown = useMemo(() => !!lines?.some((l) => !l.known), [lines]);
  // The same array while nothing changes: a new one would set the board up again and drop a piece you had picked up.
  const lastUci = k ? steps[k - 1]?.uci : start.at(-1)?.uci;
  const atLinePosition = shown === pos;
  const lastMove = useMemo(
    () => (atLinePosition && lastUci ? uciToArrow(lastUci) : null),
    [atLinePosition, lastUci],
  );

  if (lines && index >= lines.length) {
    return (
      <div
        style={{ maxWidth: 560, margin: "40px auto" }}
        className="card card-pad stack"
      >
        <h2>
          {lines.length ? t("pl.allPlayed", { n: lines.length }) : t("pl.none")}
        </h2>
        {lines.length > 0 && (
          <div className="muted">
            {t("pl.result", { good: stats.good, bad: stats.bad })}
          </div>
        )}
        <div className="row">
          {lines.length > 0 && (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setStats({ lines: 0, good: 0, bad: 0 });
                goTo(0);
              }}
            >
              {t("pl.again")}
            </button>
          )}
          <button type="button" className="btn" onClick={onExit}>
            {t("tr.back")}
          </button>
        </div>
      </div>
    );
  }

  const sans = [...startSans, ...played.map((s) => s.san)];
  return (
    <div className="train">
      <div className="board-area">
        <Board
          className={flash}
          position={shown}
          orientation={rep.side}
          movable={line && !busy && next && isMine(rep, pos) ? rep.side : null}
          lastMove={lastMove}
          shapes={shapes}
          onMove={onMove}
        />
      </div>
      <div className="stack train-panel">
        <div className="card card-pad stack">
          {header}
          <div className="small muted">
            {lines ? (
              <>
                {t("pl.lineOf", { i: index + 1, n: lines.length })}
                {attempt > 1 && t("pl.try", { n: attempt })}
                {line?.known &&
                  t(start.length ? "pl.aboutHere" : "pl.about", {
                    pct: pct(line.reach),
                  })}
              </>
            ) : (
              t("pl.finding")
            )}
          </div>
          <div className="progress">
            <div
              style={{
                width: `${lines?.length ? (index / lines.length) * 100 : 0}%`,
              }}
            />
          </div>
          <div className="small muted train-context">
            {tailOf(sans) || t("tr.start")}
          </div>
          <OpeningLabel
            keys={(lineFromSans(sans) ?? []).map((m) => m.to)}
            reserve
          />
          <div className="feedback info">
            {message ??
              (!line
                ? "…"
                : next && isMine(rep, pos)
                  ? t("tr.yourMove")
                  : t("pl.opponent"))}
          </div>
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => goTo(index)}
              disabled={!line}
            >
              {t("pl.restart")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => goTo(index + 1)}
              disabled={!line}
              title={t("pl.nextTitle")}
            >
              {t("pl.next")}
            </button>
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onExit}>
              {t("tr.stop")}
            </button>
          </div>
          <PositionLinks
            line={lineFromSans(sans) ?? []}
            positionKey={pos}
            orientation={rep.side}
          />
          <AuthorText words={[...mine, ...theirs]} />
          <div className="small faint">
            {rep.trainDepth
              ? t("pl.helpDepth", { depth: rep.trainDepth })
              : t("pl.help")}
            {unknown && t("pl.unknown")}
          </div>
        </div>
      </div>
    </div>
  );
}
