// PROTOTYPE, throwaway. Three layouts of Home, each fixing the P1 and P2 findings of
// .impeccable/critique/2026-12-22T15-49-31Z__src-components-homeview-tsx.md. Switch with ?variant=A|B|C|now.
// Sample data, held in memory. Buttons only say what they would do, so no repertoire or schedule changes.
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { formatLine, uciToArrow } from "../../lib/chess";
import { importPgn } from "../../lib/pgn";
import {
  movesAt,
  newRepertoire,
  type Repertoire,
  ROOT,
  setPaused,
  setStudy,
  stats,
} from "../../lib/repertoire";
import { buildQueue, State, syncCards } from "../../lib/srs";
import { useApp } from "../../lib/store";
import {
  forStudioScope,
  mainlinePreview,
  type StudioScope,
} from "../../lib/studioDashboard";
import { frequentMistakes, unlearnedMoves } from "../../lib/today";
import { Board } from "../Board";
import { HomeView } from "../HomeView";
import { Icon } from "../Icon";
import { Menu } from "../Menu";
import "./homePrototype.css";
import {
  type Situation,
  STATES,
  show,
  useHomeProto,
  VARIANTS,
  type Variant,
} from "./state";

const say = (message: string) =>
  useApp.getState().showToast(`Prototype: ${message}`);
const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/* ---------- Sample data ---------- */

const DAY = 864e5;
const SAMPLE = [
  {
    name: "White: 1.e4",
    side: "white",
    practiced: 0.75,
    pgn: "1. e4 e5 (1... c5 2. Nf3 d6 (2... Nc6 3. Bb5 g6 4. Bxc6 dxc6 5. d3 Bg7) 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be2 e5 7. Nb3 Be7 8. O-O) (1... e6 2. d4 d5 3. Nd2 Nf6 (3... c5 4. exd5 exd5 5. Ngf3) 4. e5 Nfd7 5. Bd3 c5 6. c3) (1... c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 c5 6. Be3) 2. Nf3 Nc6 (2... Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. d4 d5 6. Bd3) 3. Bc4 Bc5 (3... Nf6 4. d3 Be7 5. O-O O-O 6. Re1) 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. a4 *",
  },
  {
    name: "Black vs 1.e4: Caro-Kann, Classical and Advance",
    side: "black",
    practiced: 0.55,
    pgn: "1. e4 c6 2. d4 (2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6) d5 3. Nc3 (3. e5 Bf5 4. Nf3 e6 5. Be2 c5 6. Be3 Qb6) (3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6) dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 *",
  },
  {
    name: "Black vs 1.d4: Nimzo-Indian",
    side: "black",
    practiced: 0.3,
    pgn: "1. d4 Nf6 2. c4 e6 3. Nc3 (3. Nf3 d5 4. Nc3 Be7) Bb4 4. e3 (4. Qc2 O-O 5. a3 Bxc3+ 6. Qxc3 d5) O-O 5. Bd3 d5 6. Nf3 c5 7. O-O Nc6 *",
  },
] as const;

function sample(state: Situation): Repertoire[] {
  if (state === "first") return [];
  const now = Date.now();
  return SAMPLE.map(({ name, side, practiced, pgn }, k) => {
    const rep = syncCards(
      importPgn(newRepertoire("prototype", name, side), pgn).rep,
    );
    const ids = Object.keys(rep.cards);
    const cards = { ...rep.cards };
    ids.forEach((id, i) => {
      if (state !== "done" && i >= ids.length * practiced) return;
      const due = state === "due" && i % 3 === 0 ? -1 : 1 + (i % 6);
      cards[id] = {
        ...cards[id],
        state: State.Review,
        reps: 4,
        stability: 6,
        difficulty: 5,
        scheduled_days: 8,
        last_review: now - DAY,
        due: now + due * DAY,
        lapses: i % 7 === 2 ? 5 : 0,
      };
    });
    const made = { ...rep, cards, study: k === 2 || undefined };
    return state === "paused" ? setPaused(made, true) : made;
  });
}

/** Reviews done per day. The app keeps only each move's latest review, so the real chart needs a small daily log. */
const week = (state: Situation) => {
  const counts = [14, 9, 0, 17, 12, 6, state === "due" ? 0 : 16];
  return counts.map((n, i) => ({
    n,
    label: new Date(Date.now() - (6 - i) * DAY).toLocaleDateString("en", {
      weekday: "short",
    }),
  }));
};

function figures(rep: Repertoire) {
  const cards = Object.values(rep.cards);
  return {
    rep,
    lines: stats(rep).lineEnds,
    total: cards.length,
    practiced: cards.filter((c) => c.state !== State.New).length,
    due: rep.paused ? 0 : buildQueue(rep, { newLimit: 0 }).length,
    fresh: unlearnedMoves(rep).length,
    frequent: frequentMistakes([rep]).reduce((n, p) => n + p.items.length, 0),
  };
}
type Figures = ReturnType<typeof figures>;

interface HomeData {
  state: Situation;
  reps: Figures[];
  due: number;
  fresh: number;
  frequent: number;
  allPaused: boolean;
  change: (id: string, edit: (rep: Repertoire) => Repertoire) => void;
}

function useHomeData(state: Situation): HomeData {
  const [reps, setReps] = useState(() => sample(state));
  return useMemo(() => {
    const all = reps.map(figures);
    const sum = (key: "due" | "fresh") => all.reduce((n, r) => n + r[key], 0);
    return {
      state,
      reps: all,
      due: sum("due"),
      fresh: sum("fresh"),
      frequent: frequentMistakes(reps).reduce((n, p) => n + p.items.length, 0),
      allPaused: reps.length > 0 && reps.every((r) => r.paused),
      change: (id, edit) =>
        setReps((list) => list.map((r) => (r.id === id ? edit(r) : r))),
    };
  }, [reps, state]);
}

/* ---------- Today's session: what it says and which button leads, per situation ---------- */

interface Action {
  label: string;
  icon: "train" | "plus" | "upload" | "play";
  run: () => void;
}

function session(d: HomeData): {
  title: string;
  text: string;
  actions: Action[];
  note?: string;
} {
  const nextNew = d.reps.find((r) => r.fresh > 0);
  const learn: Action = {
    label: `Learn new moves (${d.fresh})`,
    icon: "plus",
    run: () => say(`starts new moves in ${nextNew?.rep.name} at once.`),
  };
  const frequent: Action = {
    label: `Practice frequent mistakes (${d.frequent})`,
    icon: "train",
    run: () => say(`starts your ${d.frequent} frequent mistakes at once.`),
  };
  const extra = [
    ...(d.fresh ? [learn] : []),
    ...(d.frequent ? [frequent] : []),
  ];

  if (!d.reps.length)
    return {
      title: "Create your first repertoire",
      text: "Add the opening moves you want to play. The app then quizzes you on them, spaced out so they stick.",
      actions: [
        {
          label: "New repertoire",
          icon: "plus",
          run: () => say("opens the New repertoire dialog."),
        },
        {
          label: "Import a PGN",
          icon: "upload",
          run: () => say("opens the PGN import."),
        },
      ],
      note: "PGN exports from Lichess studies, Chessbook and Chessable work. Tree and Check open once you have a repertoire.",
    };
  if (d.allPaused)
    return {
      title: "Training is paused",
      text: `All ${d.reps.length} repertoires are paused, so no reviews come due. Your schedule is kept.`,
      actions: [
        {
          label: "Resume training",
          icon: "play",
          run: () => {
            for (const r of d.reps)
              d.change(r.rep.id, (x) => setPaused(x, false));
            say("training resumed in this preview.");
          },
        },
      ],
    };
  if (d.due)
    return {
      title: `${count(d.due, "review")} due`,
      text: d.reps
        .filter((r) => r.due)
        .map((r) => `${r.due} in ${r.rep.name.split(",")[0]}`)
        .join(" · "),
      actions: [
        {
          label: `Review (${d.due})`,
          icon: "train",
          run: () => say(`starts the ${d.due} reviews at once.`),
        },
        ...extra,
      ],
      note: nextNew && `New moves start with ${nextNew.rep.name}.`,
    };
  if (d.fresh)
    return {
      title: "Reviews done for today",
      text: `${count(d.fresh, "new move")} ready to learn, starting with ${nextNew?.rep.name}.`,
      actions: extra,
    };
  return {
    title: "All done for today",
    text: "You have practiced every move. The next reviews come due tomorrow.",
    actions: extra,
  };
}

function SessionActions({ actions }: { actions: Action[] }) {
  return (
    <div className="hp-actions">
      {actions.map((a, i) => (
        <button
          type="button"
          key={a.label}
          className={i === 0 ? "hp-main" : "hp-second"}
          onClick={a.run}
        >
          <Icon name={a.icon} size={19} /> {a.label}
        </button>
      ))}
    </div>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return `Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}.`;
}

/* ---------- Parts of a repertoire ---------- */

const role = (rep: Repertoire) => (rep.study ? "Study" : "In play");

function RepMenu({ d, rep }: { d: HomeData; rep: Repertoire }) {
  return (
    <Menu
      label={`More for ${rep.name}`}
      items={[
        {
          label: rep.study ? "Use in my games" : "Use for study only",
          icon: "board",
          onClick: () => d.change(rep.id, (r) => setStudy(r, !r.study)),
        },
        {
          label: rep.paused ? "Resume training" : "Pause training",
          icon: rep.paused ? "play" : "pause",
          onClick: () => d.change(rep.id, (r) => setPaused(r, !r.paused)),
        },
        {
          label: "Rename…",
          onClick: () => say("opens the rename dialog."),
        },
        {
          label: "Download as PGN",
          icon: "download",
          onClick: () => say("downloads the PGN."),
        },
        {
          label: "Import a PGN…",
          icon: "upload",
          onClick: () => say("opens the PGN import."),
        },
        {
          label: "Delete…",
          icon: "trash",
          danger: true,
          onClick: () => say("asks before deleting."),
        },
      ]}
    />
  );
}

function Practiced({ f }: { f: Figures }) {
  return (
    <div className="hp-practiced">
      <div className="progress" aria-hidden="true">
        <div
          style={{ width: `${(f.practiced / Math.max(1, f.total)) * 100}%` }}
        />
      </div>
      <span className="num">
        {f.practiced} of your {f.total} moves practiced
      </span>
    </div>
  );
}

function OpenButtons({ f }: { f: Figures }) {
  const open = (where: string) => () => say(`opens ${f.rep.name} in ${where}.`);
  return (
    <div className="hp-open">
      <button type="button" className="btn" onClick={open("Build")}>
        <Icon name="board" size={15} /> Build
      </button>
      <button type="button" className="btn" onClick={open("Tree")}>
        <Icon name="tree" size={15} /> Tree
      </button>
      <button
        type="button"
        className={`btn ${f.due || f.fresh ? "primary" : ""}`}
        disabled={f.rep.paused}
        onClick={open("Train")}
      >
        <Icon name="train" size={15} /> {f.rep.paused ? "Paused" : "Train"}
      </button>
    </div>
  );
}

function LibraryHeading({ children }: { children?: ReactNode }) {
  return (
    <div className="hp-heading">
      <h2>Your repertoires</h2>
      {children}
      <button
        type="button"
        className="btn"
        onClick={() => say("opens the New repertoire dialog.")}
      >
        <Icon name="plus" size={16} /> New repertoire
      </button>
    </div>
  );
}

/* ---------- Reviews per day ---------- */

function WeekBars({ state }: { state: Situation }) {
  const days = week(state);
  const max = Math.max(...days.map((d) => d.n));
  return (
    <ol className="hp-week">
      {days.map((d, i) => (
        <li key={d.label}>
          <b className="num">{d.n}</b>
          <i style={{ height: Math.round((d.n / max) * 56) }} />
          <span>{i === 6 ? "Today" : d.label}</span>
        </li>
      ))}
    </ol>
  );
}

const weekTotal = (state: Situation) =>
  week(state).reduce((n, d) => n + d.n, 0);

/* ---------- A: today's session, then the repertoires as cards with their own position ---------- */

function SessionPanel({ d }: { d: HomeData }) {
  const s = session(d);
  return (
    <section className="hp-hero hp-hero-art" aria-label="Today's training">
      <div className="hp-hero-copy">
        <h1>{s.title}</h1>
        <p>{s.text}</p>
        <SessionActions actions={s.actions} />
        {s.note && <p className="hp-note">{s.note}</p>}
      </div>
    </section>
  );
}

function Cards({ d }: { d: HomeData }) {
  return (
    <div className="hp-cards">
      {d.reps.map((f) => (
        <CardA key={f.rep.id} d={d} f={f} />
      ))}
    </div>
  );
}

function VariantA({ d }: { d: HomeData }) {
  return (
    <>
      <SessionPanel d={d} />
      {d.reps.length > 0 && (
        <>
          <LibraryHeading />
          <Cards d={d} />
        </>
      )}
    </>
  );
}

/* ---------- A2: no session card; the repertoires lead, then what is live in the rest of the app ---------- */

function VariantD({ d }: { d: HomeData }) {
  const fresh = !d.reps.length;
  const s = session(d);
  const [lead] = s.actions;
  return (
    <>
      {fresh ? (
        <SessionPanel d={d} />
      ) : (
        <>
          <div className="hp-heading hp-heading-lead">
            <div>
              <h1>Your repertoires</h1>
              <p className="muted">{s.title}</p>
            </div>
            <div className="hp-heading-actions">
              <button
                type="button"
                className="btn lg"
                onClick={() => say("opens the New repertoire dialog.")}
              >
                <Icon name="plus" size={16} /> New repertoire
              </button>
              {lead && (
                <button
                  type="button"
                  className="btn lg primary"
                  onClick={lead.run}
                >
                  <Icon name={lead.icon} size={17} />
                  {d.due ? `Review all (${d.due})` : lead.label}
                </button>
              )}
            </div>
          </div>
          <Cards d={d} />
        </>
      )}
      <Skills fresh={fresh} due={d.state === "due"} />
      <div className="hp-pair">
        {!fresh && <Gaps />}
        <Games fresh={fresh} />
      </div>
    </>
  );
}

/** One live fact and one action per area. The real ones come from tactics/progress.ts and endgames/progress.ts. */
function Skills({ fresh, due }: { fresh: boolean; due: boolean }) {
  const areas = [
    {
      name: "Tactics",
      fact: fresh
        ? "Learn the patterns one at a time, then mix them."
        : due
          ? "5 puzzles to review"
          : "Nothing to review today",
      next: fresh ? null : "Next lesson: pins",
      action: fresh ? "Start" : due ? "Review (5)" : "Continue",
    },
    {
      name: "Endgames",
      fact: fresh
        ? "Begin with the queen mate, then pawn and rook endings."
        : due
          ? "2 endings to review"
          : "Nothing to review today",
      next: fresh ? null : "Next: rook endings, 38% mastered",
      action: fresh ? "Start" : due ? "Review (2)" : "Continue",
    },
    {
      name: "Calculation",
      fact: fresh
        ? "Work out a mate without moving the pieces."
        : "You are at mate in 3",
      next: fresh ? null : "Next: mate in 4",
      action: fresh ? "Start" : "Continue",
    },
  ];
  return (
    <section className="hp-panel">
      <h2>Skills</h2>
      <div className="hp-skills">
        {areas.map((a) => (
          <div key={a.name}>
            <h3>{a.name}</h3>
            <p>{a.fact}</p>
            {a.next && <p className="muted">{a.next}</p>}
            <button
              type="button"
              className="btn"
              onClick={() => say(`opens ${a.name} and starts at once.`)}
            >
              {a.action}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Replies the sample repertoires really have no answer to. The real list is the last gap search (checkResults.ts). */
const GAPS = [
  { line: "1. d4 Nf6 2. Nf3", rep: "Black vs 1.d4: Nimzo-Indian", often: 5 },
  { line: "1. e4 c6 2. Nf3", rep: "Black vs 1.e4: Caro-Kann", often: 12 },
  { line: "1. e4 d5", rep: "White: 1.e4", often: 15 },
];

function Gaps() {
  return (
    <section className="hp-panel hp-lines">
      <div className="hp-heading">
        <h2>Gaps to fill</h2>
        <button
          type="button"
          className="btn"
          onClick={() => say("opens Check with every gap.")}
        >
          See all
        </button>
      </div>
      <p className="muted">Common replies you have no answer to yet.</p>
      <ul>
        {GAPS.map((g) => (
          <li key={g.line}>
            <div>
              <b>{g.line}</b>
              <span className="muted">
                {g.rep} · about 1 in {g.often} games
              </span>
            </div>
            <button
              type="button"
              className="btn"
              aria-label={`Add an answer to ${g.line}`}
              onClick={() => say(`opens Build after ${g.line}.`)}
            >
              Add answer
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const GAMES = [
  {
    result: "Won",
    who: "tactical_tim",
    how: "Followed your repertoire to move 7",
  },
  {
    result: "Lost",
    who: "rookhouse",
    how: "You left your repertoire at move 5",
  },
  {
    result: "Drew",
    who: "e4enjoyer",
    how: "Opponent left your repertoire at move 4",
  },
];

function Games({ fresh }: { fresh: boolean }) {
  return (
    <section className="hp-panel hp-lines">
      <div className="hp-heading">
        <h2>Your games</h2>
        <button
          type="button"
          className="btn"
          onClick={() => say("opens the game import.")}
        >
          Import games
        </button>
      </div>
      {fresh ? (
        <p className="muted">
          Import your Lichess or PGN games to find the mistakes worth training.
        </p>
      ) : (
        <>
          <div className="hp-games-lead">
            <p>8 mistakes from your games to train</p>
            <button
              type="button"
              className="btn"
              onClick={() => say("starts the 8 mistakes at once.")}
            >
              Train (8)
            </button>
          </div>
          <ul>
            {GAMES.map((g) => (
              <li key={g.who}>
                <div>
                  <b>
                    {g.result} against {g.who}
                  </b>
                  <span className="muted">{g.how}</span>
                </div>
                <button
                  type="button"
                  className="btn"
                  aria-label={`Open the game against ${g.who}`}
                  onClick={() => say(`opens the game against ${g.who}.`)}
                >
                  Open
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Each button starts that training for this repertoire at once, and carries its own count. */
function TrainButtons({ d, f }: { d: HomeData; f: Figures }) {
  const { rep } = f;
  if (rep.paused)
    return (
      <button
        type="button"
        className="btn hp-resume"
        onClick={() => d.change(rep.id, (r) => setPaused(r, false))}
      >
        <Icon name="play" size={15} /> Resume training
      </button>
    );
  const kinds = [
    { n: f.due, label: "Review", what: "due reviews" },
    { n: f.fresh, label: "Learn", what: "new moves" },
    { n: f.frequent, label: "Mistakes", what: "moves you often miss" },
  ];
  return (
    <div className="hp-train">
      {kinds.map((k) => (
        <button
          type="button"
          key={k.label}
          disabled={!k.n}
          aria-label={`${k.label}: ${k.n} ${k.what} in ${rep.name}`}
          title={`${k.n} ${k.what}`}
          onClick={() => say(`starts the ${k.n} ${k.what} in ${rep.name}.`)}
        >
          <b className="num">{k.n}</b>
          {k.label}
        </button>
      ))}
    </div>
  );
}

function CardA({ d, f }: { d: HomeData; f: Figures }) {
  const frame = mainlinePreview(f.rep, 8).at(-1);
  return (
    <article className="hp-card">
      <div className="hp-card-top">
        <div className="hp-thumb" aria-hidden="true">
          <Board
            position={frame?.key ?? ROOT}
            orientation={f.rep.side}
            movable={null}
          />
        </div>
        <div className="hp-card-name">
          <h3>{f.rep.name}</h3>
          <span className="muted">
            {role(f.rep)} · {count(f.lines, "line")}
            {f.rep.paused && " · Training paused"}
          </span>
          <div className="hp-edit">
            {(["Build", "Tree"] as const).map((where) => (
              <button
                type="button"
                className="btn"
                key={where}
                onClick={() => say(`opens ${f.rep.name} in ${where}.`)}
              >
                <Icon name={where === "Build" ? "board" : "tree"} size={15} />
                {where}
              </button>
            ))}
          </div>
        </div>
        <RepMenu d={d} rep={f.rep} />
      </div>
      <Practiced f={f} />
      <TrainButtons d={d} f={f} />
    </article>
  );
}

/* ---------- B: closest to today's Home, with repertoires and progress side by side ---------- */

function VariantB({ d }: { d: HomeData }) {
  const s = session(d);
  return (
    <>
      <header className="studio-editorial-head hp-head-b">
        <div className="studio-editorial-copy">
          <h1>{greeting()}</h1>
        </div>
      </header>
      <section className="hp-hero hp-hero-b" aria-label="Today's training">
        <div>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
          {s.note && <p className="hp-note">{s.note}</p>}
        </div>
        <SessionActions actions={s.actions} />
      </section>
      {d.reps.length > 0 && (
        <div className="hp-split">
          <section>
            <LibraryHeading />
            <div className="hp-list">
              {d.reps.map((f) => (
                <CardB key={f.rep.id} d={d} f={f} />
              ))}
            </div>
          </section>
          <div className="hp-side">
            <ProgressB d={d} />
            <LinePreview reps={d.reps} />
          </div>
        </div>
      )}
    </>
  );
}

function CardB({ d, f }: { d: HomeData; f: Figures }) {
  const { rep } = f;
  return (
    <article className="hp-card">
      <div className="hp-card-top">
        <div className={`side-icon ${rep.side}`} aria-hidden="true">
          {rep.side === "white" ? "♔" : "♚"}
        </div>
        <div className="hp-card-name">
          <h3>{rep.name}</h3>
          <span className="hp-counts num">
            <b className={f.due ? "tone-due" : "muted"}>{f.due} due</b>
            <b className={f.fresh ? "tone-accent" : "muted"}>{f.fresh} new</b>
            <span className="muted">{count(f.lines, "line")}</span>
          </span>
        </div>
        <RepMenu d={d} rep={rep} />
      </div>
      <div className="hp-use">
        <fieldset className="hp-seg">
          <legend className="sr-only">Use of {rep.name}</legend>
          {[false, true].map((study) => (
            <button
              type="button"
              key={String(study)}
              aria-pressed={!!rep.study === study}
              onClick={() => d.change(rep.id, (r) => setStudy(r, study))}
            >
              {study ? "Study" : "In play"}
            </button>
          ))}
        </fieldset>
        <label className="hp-check">
          <input
            type="checkbox"
            checked={!rep.paused}
            onChange={() => d.change(rep.id, (r) => setPaused(r, !r.paused))}
          />
          {rep.paused ? "Training paused" : "Training on"}
        </label>
      </div>
      <Practiced f={f} />
      <OpenButtons f={f} />
    </article>
  );
}

const SCOPES: [StudioScope, string][] = [
  ["training", "Training"],
  ["play", "In play"],
  ["study", "Study"],
  ["all", "All"],
];

function ProgressB({ d }: { d: HomeData }) {
  const [scope, setScope] = useState<StudioScope>("training");
  const kept = new Set(
    forStudioScope(
      d.reps.map((r) => r.rep),
      scope,
    ).map((r) => r.id),
  );
  const shown = d.reps.filter((r) => kept.has(r.rep.id));
  const sum = (key: "practiced" | "total" | "lines") =>
    shown.reduce((n, r) => n + r[key], 0);
  return (
    <section className="hp-panel">
      <h2>Your progress</h2>
      <p className="muted">
        {weekTotal(d.state)} reviews in the last 7 days, all repertoires
      </p>
      <WeekBars state={d.state} />
      <fieldset className="hp-seg hp-seg-wide">
        <legend className="sr-only">Repertoires to count</legend>
        {SCOPES.map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={scope === value}
            onClick={() => setScope(value)}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <p className="hp-total num">
        {shown.length
          ? `${sum("practiced")} of ${sum("total")} moves practiced · ${count(sum("lines"), "line")}`
          : "No repertoires here."}
      </p>
    </section>
  );
}

/** Replays a main line. Its picker changes only this preview, never the repertoire Build opens. */
function LinePreview({ reps }: { reps: Figures[] }) {
  const [id, setId] = useState(reps[0].rep.id);
  const [ply, setPly] = useState(6);
  const rep = (reps.find((r) => r.rep.id === id) ?? reps[0]).rep;
  const frames = useMemo(() => mainlinePreview(rep), [rep]);
  const at = Math.min(ply, frames.length - 1);
  const frame = frames[at];
  return (
    <section className="hp-panel hp-preview">
      <h2>Replay a main line</h2>
      <select
        className="input"
        aria-label="Repertoire to replay"
        value={rep.id}
        onChange={(e) => {
          setId(e.target.value);
          setPly(6);
        }}
      >
        {reps.map((r) => (
          <option key={r.rep.id} value={r.rep.id}>
            {r.rep.name}
          </option>
        ))}
      </select>
      <div className="hp-preview-board">
        <Board
          position={frame.key}
          orientation={rep.side}
          movable={null}
          lastMove={frame.uci ? uciToArrow(frame.uci) : null}
        />
      </div>
      <div className="hp-preview-nav">
        <button
          type="button"
          className="btn icon"
          aria-label="Previous move"
          disabled={at === 0}
          onClick={() => setPly(at - 1)}
        >
          <Icon name="prev" />
        </button>
        <span aria-live="polite">
          {at
            ? formatLine(frames.slice(1, at + 1).flatMap((m) => m.san ?? []))
            : "Starting position"}
        </span>
        <button
          type="button"
          className="btn icon"
          aria-label="Next move"
          disabled={at === frames.length - 1}
          onClick={() => setPly(at + 1)}
        >
          <Icon name="next" />
        </button>
      </div>
    </section>
  );
}

/* ---------- C: the first position to train on a large board, then the repertoires as a table ---------- */

/** The moves that lead to a position, shortest way first. */
function pathTo(rep: Repertoire, key: string): string[] {
  const queue: [string, string[]][] = [[ROOT, []]];
  const seen = new Set([ROOT]);
  for (const [at, sans] of queue) {
    if (at === key) return sans;
    for (const m of movesAt(rep, at)) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      queue.push([m.to, [...sans, m.san]]);
    }
  }
  return [];
}

function firstPosition(d: HomeData) {
  const next = d.reps.find((r) => r.due) ?? d.reps.find((r) => r.fresh);
  const rep = next?.rep ?? d.reps[0]?.rep;
  if (!rep) return { key: ROOT, side: "white" as const, caption: null };
  // The third one in the queue: the first is often move one, which says little about the opening.
  const queue = next?.due
    ? buildQueue(rep, { newLimit: 0 })
    : unlearnedMoves(rep);
  const key =
    (queue[2] ?? queue[0])?.from ?? mainlinePreview(rep, 8).at(-1)?.key ?? ROOT;
  return {
    key,
    side: rep.side,
    caption: next
      ? `${rep.name.split(",")[0]}, after ${formatLine(pathTo(rep, key)) || "the start"}. What do you play?`
      : null,
  };
}

function VariantC({ d }: { d: HomeData }) {
  const s = session(d);
  const first = useMemo(() => firstPosition(d), [d]);
  return (
    <>
      <section className="hp-hero hp-hero-board" aria-label="Today's training">
        <div className="hp-big-board">
          <Board position={first.key} orientation={first.side} movable={null} />
        </div>
        <div className="hp-hero-copy">
          <h1>{s.title}</h1>
          <p>{s.text}</p>
          {first.caption && <p className="hp-ask">{first.caption}</p>}
          <SessionActions actions={s.actions} />
          {s.note && <p className="hp-note">{s.note}</p>}
        </div>
      </section>
      {d.reps.length > 0 && (
        <section className="hp-panel hp-table-panel">
          <LibraryHeading>
            <span className="muted">
              {weekTotal(d.state)} reviews in the last 7 days
            </span>
          </LibraryHeading>
          <div className="hp-rows">
            {d.reps.map((f) => (
              <article className="hp-row" key={f.rep.id}>
                <div className={`side-icon ${f.rep.side}`} aria-hidden="true">
                  {f.rep.side === "white" ? "♔" : "♚"}
                </div>
                <div className="hp-card-name">
                  <h3>{f.rep.name}</h3>
                  <span className="muted">
                    {role(f.rep)} · {count(f.lines, "line")}
                    {f.rep.paused && " · Training paused"}
                  </span>
                </div>
                <span className="hp-counts num">
                  <b className={f.due ? "tone-due" : "muted"}>{f.due} due</b>
                  <b className={f.fresh ? "tone-accent" : "muted"}>
                    {f.fresh} new
                  </b>
                </span>
                <Practiced f={f} />
                <OpenButtons f={f} />
                <RepMenu d={d} rep={f.rep} />
              </article>
            ))}
          </div>
          <WeekBars state={d.state} />
        </section>
      )}
    </>
  );
}

/* ---------- The page and the switcher ---------- */

const LAYOUTS = { A: VariantA, D: VariantD, B: VariantB, C: VariantC };
/** B and C lost to A; they stay reachable by address only (?variant=B). */
const SHOWN = { A: "A1", D: "A2", now: "Now" } as const;
const TABS = Object.keys(SHOWN) as (keyof typeof SHOWN)[];

function Prototype({
  variant,
  state,
}: {
  variant: keyof typeof LAYOUTS;
  state: Situation;
}) {
  const d = useHomeData(state);
  useEffect(() => useHomeProto.setState({ due: d.due }), [d.due]);
  const Layout = LAYOUTS[variant];
  return (
    <div className={`hp hp-${variant}`}>
      <Layout d={d} />
    </div>
  );
}

function Switcher({ variant, state }: { variant: Variant; state: Situation }) {
  useEffect(() => {
    const keys: Variant[] = TABS;
    const step = (e: KeyboardEvent) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const el = e.target as HTMLElement;
      if (!by || el.closest("input, textarea, select, [contenteditable]"))
        return;
      show({
        variant: keys[(keys.indexOf(variant) + by + keys.length) % keys.length],
      });
    };
    addEventListener("keydown", step);
    return () => removeEventListener("keydown", step);
  }, [variant]);
  return (
    <div className="hp-switcher" role="toolbar" aria-label="Prototype">
      <div className="hp-switcher-tabs">
        {TABS.map((v) => (
          <button
            type="button"
            key={v}
            title={VARIANTS[v]}
            aria-pressed={v === variant}
            onClick={() => show({ variant: v })}
          >
            {SHOWN[v]}
          </button>
        ))}
      </div>
      <span className="hp-switcher-name">{VARIANTS[variant]}</span>
      {variant !== "now" && (
        <select
          aria-label="Situation"
          value={state}
          onChange={(e) => show({ state: e.target.value as Situation })}
        >
          {Object.entries(STATES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export function HomePrototype() {
  const { variant, state } = useHomeProto();
  return (
    <>
      {variant === "now" ? (
        <HomeView />
      ) : (
        <Prototype key={state} variant={variant} state={state} />
      )}
      <Switcher variant={variant} state={state} />
    </>
  );
}
