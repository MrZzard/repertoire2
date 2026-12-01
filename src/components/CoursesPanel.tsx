import { useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { allSections, PUZZLE_GROUPS } from '../lib/endgames/curriculum';
import { allMotifs } from '../lib/tactics/curriculum';
import {
  courses,
  deleteCourse,
  guessTarget,
  importCourse,
  needsReimport,
  saveCourse,
  sectionForFen,
  useCoursesVersion,
  type ChapterTarget,
  type Course,
  type CourseKind,
} from '../lib/courses/courses';

const KIND_LABEL: Record<CourseKind, string> = { endgames: 'Endgames', mates: 'Mating patterns', tactics: 'Tactics' };

/** Lichess mating-pattern tests a mate chapter can join. */
const MATE_TESTS = PUZZLE_GROUPS.filter((g) => g.id.startsWith('patterns')).flatMap((g) => g.tests);

const targetKey = (t: ChapterTarget) => ('theme' in t ? `${t.to}:${t.theme}` : t.to);
const fromKey = (k: string): ChapterTarget => {
  const [to, theme] = k.split(':');
  return theme ? ({ to, theme } as ChapterTarget) : ({ to } as ChapterTarget);
};

/** Your own material: import PGN courses, see where each chapter goes in the track, change it, delete a course. */
export function CoursesPanel() {
  useCoursesVersion();
  const list = courses();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    let last: string | null = null;
    try {
      for (const f of Array.from(files)) {
        const c = importCourse(f.name, await f.text());
        if (!c.items.length) {
          setError(`No positions found in ${f.name}.`);
          continue;
        }
        await saveCourse(c);
        last = c.id;
      }
    } catch (e) {
      setError(`Could not read the file: ${(e as Error).message}`);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
    if (last) setOpenId(last);
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <section className="card card-pad stack">
        <h2 style={{ fontSize: 20 }}>Your own material</h2>
        <div className="small" style={{ lineHeight: 1.55 }}>
          Import a course you own as a PGN file (Chessable, ChessMood, a book you typed in…). Its positions join the same training track:
          endgame positions go into the endgame sections that fit their material and are judged by the tablebase, mating patterns go into the
          pattern tests, your positions before the Lichess ones; tactics become bonus practice per motif under Tactics → Your courses (in the
          author’s order, with their own reviews, no rating). The author’s line and text are shown after you have played a position.
        </div>
        <div className="small muted">
          Your courses stay in this browser. With Google Drive connected (Settings) they are also kept in your own Drive, so your other devices
          get them too; they are never uploaded anywhere else.
        </div>
        <div className="row wrap" style={{ gap: 10 }}>
          <button className="btn primary" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="upload" size={14} /> {busy ? 'Reading…' : 'Import a PGN file'}
          </button>
          <input ref={input} type="file" accept=".pgn,application/x-chess-pgn,text/plain" multiple hidden onChange={(e) => void onFiles(e.target.files)} data-testid="course-file" />
        </div>
        {error && <div className="feedback bad">{error}</div>}
      </section>

      {list.map((c) => (
        <CourseCard key={c.id} course={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} onReimport={() => input.current?.click()} />
      ))}
    </div>
  );
}

function CourseCard({ course, open, onToggle, onReimport }: { course: Course; open: boolean; onToggle: () => void; onReimport: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const puzzles = course.items.filter((i) => i.kind === 'puzzle').length;
  const lessons = course.items.length - puzzles;
  const used = course.chapters.filter((ch) => ch.target.to !== 'skip').length;

  const setKind = (kind: CourseKind) =>
    void saveCourse({ ...course, kind, chapters: course.chapters.map((ch) => ({ ...ch, target: guessTarget(kind, ch, course.items) })) });
  const setTarget = (index: number, target: ChapterTarget) =>
    void saveCourse({ ...course, chapters: course.chapters.map((ch) => (ch.index === index ? { ...ch, target } : ch)) });

  return (
    <section className="card card-pad stack course-card">
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>{course.name}</h3>
          <div className="small muted">
            {KIND_LABEL[course.kind]} · {puzzles} positions{lessons ? ` · ${lessons} text pages` : ''} · {course.chapters.length} chapters, {used} in the
            track{course.skipped ? ` · ${course.skipped} unreadable, left out` : ''}
          </div>
        </div>
        <button className="btn sm" onClick={onToggle} aria-expanded={open}>
          {open ? 'Close' : 'Where it goes'}
        </button>
        {confirm ? (
          <>
            <button className="btn sm danger" onClick={() => void deleteCourse(course.id)}>
              Delete it
            </button>
            <button className="btn sm ghost" onClick={() => setConfirm(false)}>
              Keep
            </button>
          </>
        ) : (
          <button className="btn sm ghost" onClick={() => setConfirm(true)} title="Delete this course from this device (your scores stay)">
            <Icon name="trash" size={13} />
          </button>
        )}
      </div>
      {needsReimport(course) && (
        <div className="feedback bad small row wrap" style={{ gap: 10, alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 200 }}>
            Imported with an older version: some puzzles start with the opponent’s mistake. Import the same file again on this device (or
            let Google Drive bring the new copy); your chapters and scores stay.
          </span>
          <button className="btn sm primary" onClick={onReimport}>
            <Icon name="upload" size={13} /> Import again
          </button>
        </div>
      )}
      {open && <Mapping course={course} onKind={setKind} onTarget={setTarget} />}
    </section>
  );
}

function Mapping({ course, onKind, onTarget }: { course: Course; onKind: (k: CourseKind) => void; onTarget: (i: number, t: ChapterTarget) => void }) {
  const sectionTitle = useMemo(() => new Map(allSections().map((s) => [s.id, s.title])), []);
  const options = (kind: CourseKind): { key: string; label: string }[] => {
    if (kind === 'endgames')
      return [
        { key: 'endgames', label: 'Endgame path (by material)' },
        { key: 'endgame-test', label: 'Endgame test (mixed)' },
        { key: 'skip', label: 'Leave out' },
      ];
    if (kind === 'mates')
      return [
        ...MATE_TESTS.map((t) => ({ key: `mate:${t.theme}`, label: `Pattern test: ${t.title}` })),
        { key: 'mate-new', label: 'New pattern test (this chapter)' },
        { key: 'skip', label: 'Leave out' },
      ];
    return [
      ...allMotifs()
        .filter((m) => !m.course)
        .map((m) => ({ key: `tactic:${m.theme}`, label: `Motif: ${m.name}` })),
      { key: 'tactic-new', label: 'A chapter of its own' },
      { key: 'tactic-test', label: 'Mixed test (motif not named)' },
      { key: 'skip', label: 'Leave out' },
    ];
  };
  const opts = options(course.kind);

  return (
    <div className="stack" style={{ gap: 10 }}>
      <label className="row small" style={{ gap: 8 }}>
        <span className="muted">This course is about</span>
        <select className="input" value={course.kind} onChange={(e) => onKind(e.target.value as CourseKind)}>
          {(Object.keys(KIND_LABEL) as CourseKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="course-map">
        {course.chapters.map((ch) => {
          const items = course.items.filter((i) => i.chapter === ch.index);
          const n = items.filter((i) => i.kind === 'puzzle').length;
          const key = targetKey(ch.target);
          const known = opts.some((o) => o.key === key);
          let where = '';
          if (ch.target.to === 'endgames' && items.length) {
            const count = new Map<string, number>();
            for (const i of items) {
              const sec = sectionForFen(i.fen);
              count.set(sec, (count.get(sec) ?? 0) + 1);
            }
            where = [...count].sort((a, b) => b[1] - a[1]).map(([s, k]) => `${sectionTitle.get(s) ?? s} ${k}`).join(' · ');
          }
          return (
            <div key={ch.index} className="course-map-row">
              <div style={{ minWidth: 0 }}>
                <div className="course-map-title">{ch.title}</div>
                <div className="small muted">
                  {n} position{n === 1 ? '' : 's'}
                  {items.length - n ? ` · ${items.length - n} text` : ''}
                  {items.some((i) => i.test) ? ' · test' : ''}
                  {where ? ` → ${where}` : ''}
                </div>
              </div>
              <select className="input" value={known ? key : 'skip'} onChange={(e) => onTarget(ch.index, fromKey(e.target.value))} aria-label={`Where “${ch.title}” goes`}>
                {opts.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
}
