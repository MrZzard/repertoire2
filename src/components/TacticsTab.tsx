import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon';
import type { RunSpec } from './SetRunner';
import type { RunResult } from './PuzzleRun';
import { activeProfile, useApp } from '../lib/store';
import { allMotifs, COMBINATION_THEMES, modules, motifByTheme, PHASE_INFO, PHASES, type Module, type Motif } from '../lib/tactics/curriculum';
import { courses, courseTacticChapters, courseTacticIds, courseTacticLessons, courseTacticTests, needsReimport, useCoursesVersion } from '../lib/courses/courses';
import { CourseNotes } from './CourseNotes';
import { loadPuzzles, pickPuzzles, type TPuzzle } from '../lib/tactics/lichess';
import {
  addMisses,
  advanceWood,
  applyRatings,
  cycleOrder,
  dueReviews,
  interleave,
  learnNeed,
  moduleCollection,
  moduleProgress,
  moduleStep,
  roundOf,
  startRound,
  usedIds,
  woodNeed,
  newWood,
  nextModule,
  phaseResult,
  reviewResult,
  woodMastered,
  woodTarget,
  type CourseRun,
  type WoodState,
  type CustomSet,
  type ModuleState,
  type TacticsProgress,
} from '../lib/tactics/progress';

export function useTactics(): TacticsProgress | undefined {
  return useApp((s) => activeProfile(s)?.tactics);
}

/** Puzzles per woodpecker session: a cycle is done in several sittings. */
const WOOD_CHUNK = 20;

const fmt = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const isCombination = (p: TPuzzle) => p.themes.filter((t) => COMBINATION_THEMES.has(t)).length >= 2;

/** In the order the ids were stored (a set loaded again plays the same way). */
async function inOrder(ids: string[]): Promise<TPuzzle[]> {
  const map = await loadPuzzles(ids);
  return ids.map((id) => map.get(id)).filter((p): p is TPuzzle => !!p);
}

export function TacticsTab({ progress, onRun }: { progress: TacticsProgress; onRun: (spec: RunSpec) => void }) {
  const update = useApp((s) => s.updateTactics);
  const setTab = useApp((s) => s.setSkillsTab);
  useCoursesVersion();
  const MODULES = modules();
  const courseTests = courseTacticTests();
  const due = useMemo(() => dueReviews(progress), [progress]);
  const next = nextModule(progress);
  const [showCustom, setShowCustom] = useState(false);
  const [openModule, setOpenModule] = useState<string | null>(next?.id ?? null);

  // Positions of your courses that were missed before they became bonus material: into the course reviews.
  useEffect(() => {
    const own = Object.keys(progress.reviews).filter((id) => id.startsWith('c:'));
    if (!own.length) return;
    update((p) => {
      const reviews = { ...p!.reviews };
      const courseReviews = { ...p!.courseReviews };
      for (const id of own) {
        courseReviews[id] = reviews[id];
        delete reviews[id];
      }
      return { ...p!, reviews, courseReviews };
    });
  }, [progress.reviews, update]);

  // ---- Saving results ----
  // Positions from your courses have no rating: they do not move yours.
  const rateFirst = (results: RunResult[]) =>
    update((p) => applyRatings(p!, results.filter((r) => !r.id.startsWith('c:')).map((r) => ({ rating: r.rating, solved: r.solved }))));
  const missed = (results: RunResult[]) => {
    const ids = results.filter((r) => !r.solved).map((r) => r.id);
    if (ids.length) update((p) => ({ ...p!, reviews: addMisses(p!.reviews, ids) }));
  };
  const setModule = (id: string, fn: (st: ModuleState) => ModuleState) =>
    update((p) => ({ ...p!, modules: { ...p!.modules, [id]: fn(p!.modules[id] ?? { learn: {} }) } }));

  // ---- Runs ----
  const runLearn = (mod: Module, motif: Motif) => {
    const existing = progress.modules[mod.id]?.learn[motif.theme];
    const firstRun = !existing || existing.runs === 0;
    onRun({
      title: `Learn: ${motif.name}`,
      subtitle: mod.title,
      showMotif: motif,
      resumeKey: `learn:${mod.id}:${motif.theme}`,
      build: async () => {
        const used = usedIds(progress);
        const rating = progress.rating + PHASES.learn.offset;
        if (existing?.ids.length) {
          // The same set again, without positions of your courses (bonus material, outside the path), filled up with new ones
          // when it is short (after two misses in a row, only the missed ones stay).
          const kept = (await inOrder(existing.ids)).filter((x) => !x.id.startsWith('c:'));
          if (kept.length < PHASES.learn.size) {
            const more = await pickPuzzles({ theme: motif.theme, rating, count: PHASES.learn.size - kept.length, exclude: used });
            kept.push(...more);
            setModule(mod.id, (st) => ({ ...st, learn: { ...st.learn, [motif.theme]: { ...st.learn[motif.theme]!, ids: kept.map((x) => x.id) } } }));
          }
          return kept.sort(() => Math.random() - 0.5);
        }
        const ps = await pickPuzzles({ theme: motif.theme, rating, count: PHASES.learn.size, exclude: used });
        if (!ps.length) throw new Error('Lichess sent no puzzles for this motif. Try again later.');
        setModule(mod.id, (st) => ({
          ...st,
          startRating: st.startRating ?? progress.rating,
          learn: { ...st.learn, [motif.theme]: { ids: ps.map((x) => x.id), runs: 0, last: 0, best: 0, passed: false } },
        }));
        return ps;
      },
      onComplete: (results) => {
        const share = results.filter((r) => r.solved).length / results.length;
        const runs = (existing?.runs ?? 0) + 1;
        // Missed twice or more: the next try keeps the puzzles you missed and adds new ones, so it does not become a memory test.
        const refresh = share < learnNeed && runs >= 2;
        const missedIds = results.filter((r) => !r.solved).map((r) => r.id);
        setModule(mod.id, (st) => {
          const ph = phaseResult(st.learn[motif.theme], st.learn[motif.theme]?.ids ?? results.map((r) => r.id), share, learnNeed);
          return { ...st, learn: { ...st.learn, [motif.theme]: refresh ? { ...ph, ids: missedIds } : ph } };
        });
        if (firstRun) rateFirst(results);
        missed(results);
        return [
          share >= learnNeed
            ? `${motif.name}: passed (${Math.round(share * 100)}%). On to the next step.`
            : refresh
              ? `${Math.round(share * 100)}% — ${PHASES.learn.pass} of ${PHASES.learn.size} is the aim. Next time: the ones you missed, with new ones.`
              : `${Math.round(share * 100)}% — ${PHASES.learn.pass} of ${PHASES.learn.size} is the aim. Play the same set again: repetition is how the pattern sticks.`,
        ];
      },
    });
  };

  const runMix = (mod: Module) => {
    const existing = progress.modules[mod.id]?.mix;
    const firstRun = !existing || existing.runs === 0;
    onRun({
      title: 'Mix',
      subtitle: mod.title,
      resumeKey: `mix:${mod.id}`,
      askMotif: mod.motifs,
      build: async () => {
        if (existing?.ids.length && (existing.passed || !existing.ids.some((id) => id.startsWith('c:')))) return inOrder(existing.ids);
        // A new set (or one not passed that still had positions of your courses: those are bonus material now).
        const exclude = usedIds(progress);
        const per = Math.ceil(PHASES.mix.size / mod.motifs.length);
        const groups: TPuzzle[][] = [];
        for (const motif of mod.motifs) {
          const ps = await pickPuzzles({ theme: motif.theme, rating: progress.rating + PHASES.mix.offset, count: per, exclude });
          ps.forEach((x) => exclude.add(x.id));
          groups.push(ps);
        }
        const ps = interleave(groups).slice(0, PHASES.mix.size);
        setModule(mod.id, (st) => ({ ...st, mix: { ids: ps.map((x) => x.id), runs: existing?.runs ?? 0, last: existing?.last ?? 0, best: existing?.best ?? 0, passed: false } }));
        return ps;
      },
      onComplete: (results) => {
        const share = results.filter((r) => r.solved).length / results.length;
        const named = results.filter((r) => r.motifOk).length / results.length;
        setModule(mod.id, (st) => ({ ...st, mix: phaseResult(st.mix, st.mix?.ids ?? [], share, PHASES.mix.pass, named) }));
        if (firstRun) rateFirst(results);
        missed(results);
        return [
          share >= PHASES.mix.pass ? `Passed: ${Math.round(share * 100)}% solved.` : `${Math.round(share * 100)}% solved — ${Math.round(PHASES.mix.pass * 100)}% is the aim. Play the set again.`,
          `You named the motif ${Math.round(named * 100)}% of the time. Recognising it is half of finding it.`,
        ];
      },
    });
  };

  const runCombine = (mod: Module) => {
    const existing = progress.modules[mod.id]?.combine;
    const firstRun = !existing || existing.runs === 0;
    onRun({
      title: 'Combine',
      subtitle: mod.title,
      resumeKey: `combine:${mod.id}`,
      build: async () => {
        if (existing?.ids.length) return inOrder(existing.ids);
        const exclude = usedIds(progress);
        const per = Math.ceil(PHASES.combine.size / mod.motifs.length) + 1;
        const groups: TPuzzle[][] = [];
        for (const motif of mod.motifs) {
          const ps = await pickPuzzles({ theme: motif.theme, rating: progress.rating + PHASES.combine.offset, count: per, exclude, accept: isCombination, spread: 250 });
          ps.forEach((x) => exclude.add(x.id));
          groups.push(ps);
        }
        const ps = interleave(groups).slice(0, PHASES.combine.size);
        setModule(mod.id, (st) => ({ ...st, combine: { ids: ps.map((x) => x.id), runs: 0, last: 0, best: 0, passed: false } }));
        return ps;
      },
      onComplete: (results) => {
        const share = results.filter((r) => r.solved).length / results.length;
        setModule(mod.id, (st) => ({ ...st, combine: phaseResult(st.combine, st.combine?.ids ?? [], share, PHASES.combine.pass) }));
        if (firstRun) rateFirst(results);
        missed(results);
        return [share >= PHASES.combine.pass ? `Passed: ${Math.round(share * 100)}%. Now the woodpecker cycles.` : `${Math.round(share * 100)}% — ${Math.round(PHASES.combine.pass * 100)}% is the aim. These are at your own rating: play them again.`];
      },
    });
  };

  const runWood = (title: string, subtitle: string, ids: string[], wood: WoodLike, save: (fn: (w: NonNullable<WoodLike>) => NonNullable<WoodLike>) => void) => {
    const w = wood ?? newWood();
    const order = cycleOrder(ids, w.cycle);
    const chunk = order.slice(w.pos, w.pos + WOOD_CHUNK);
    onRun({
      title: `${title} · cycle ${w.cycle}`,
      subtitle,
      autoNext: true,
      timeTarget: woodTarget(w) ? Math.round(((woodTarget(w) ?? 0) * chunk.length) / ids.length) : null,
      build: () => inOrder(chunk),
      onResult: (r) => {
        save((cur) => advanceWood(cur, ids.length, [{ solved: r.solved, ms: r.ms }]));
        if (!r.solved) missed([r]);
      },
      onComplete: (results) => {
        const left = ids.length - Math.min(ids.length, w.pos + results.length);
        const solved = results.filter((r) => r.solved).length;
        const lines = [`${solved} of ${results.length} at the first try.`];
        if (left > 0) lines.push(`${left} puzzles left in cycle ${w.cycle}.`);
        else lines.push(`Cycle ${w.cycle} complete. The next cycle has the same puzzles in a new order, and a time target of 60% of this one.`);
        return lines;
      },
    });
  };

  const runModuleWood = (mod: Module) => {
    const st = progress.modules[mod.id];
    const save = (fn: (w: WoodState) => WoodState) => setModule(mod.id, (s) => ({ ...s, wood: fn(s.wood ?? newWood()) }));
    const need = woodNeed(mod, st);
    if (!need) return runWood('Woodpecker', mod.title, moduleCollection(mod, st), st?.wood, save);
    // Before the first cycle: the collection is filled up to its size with new puzzles of the module's motifs, a little
    // below your rating (a woodpecker set should be solvable: speed comes from seeing it at once).
    const per = Math.ceil(need / mod.motifs.length) + 2;
    let ids: string[] = [];
    onRun({
      title: 'Woodpecker · cycle 1',
      subtitle: `${mod.title} · making the collection of ${PHASES.woodpecker.size}`,
      autoNext: true,
      build: async () => {
        const exclude = usedIds(progress);
        const groups: TPuzzle[][] = [];
        for (const motif of mod.motifs) {
          const ps = await pickPuzzles({ theme: motif.theme, rating: progress.rating + PHASES.woodpecker.offset, count: per, exclude });
          ps.forEach((x) => exclude.add(x.id));
          groups.push(ps);
        }
        const extra = interleave(groups).slice(0, need).map((x) => x.id);
        ids = [...moduleCollection(mod, st), ...extra];
        setModule(mod.id, (s) => ({ ...s, woodExtra: extra }));
        return inOrder(cycleOrder(ids, 1).slice(0, WOOD_CHUNK));
      },
      onResult: (r) => {
        save((cur) => advanceWood(cur, ids.length, [{ solved: r.solved, ms: r.ms }]));
        if (!r.solved) missed([r]);
      },
      onComplete: (results) => [`${results.filter((r) => r.solved).length} of ${results.length} at the first try. ${ids.length - results.length} puzzles left in cycle 1.`],
    });
  };

  const newRound = (mod: Module) => {
    setModule(mod.id, (st) => startRound(mod, st, progress.rating));
    setOpenModule(mod.id);
  };

  const runStep = (mod: Module) => {
    const step = moduleStep(mod, progress.modules[mod.id]);
    if (step.phase === 'learn') runLearn(mod, step.motif);
    else if (step.phase === 'mix') runMix(mod);
    else if (step.phase === 'combine') runCombine(mod);
    else runModuleWood(mod);
  };

  /** All of your course's positions for a motif, in the author's order: bonus practice, outside the path and the rating.
   *  Goes on where you stopped; misses get their own spaced reviews. */
  const runOwn = (theme: string, name: string) => {
    const ids = courseTacticIds(theme);
    const run = progress.courseRuns?.[theme];
    const seen = new Set((run?.done ?? []).filter((id) => ids.includes(id)));
    const fresh = seen.size >= ids.length;
    const left = fresh ? ids : ids.filter((id) => !seen.has(id));
    const saveRun = (fn: (r: CourseRun) => CourseRun) =>
      update((p) => {
        const prev = p!.courseRuns?.[theme] ?? { done: [], solved: 0, passes: 0 };
        return { ...p!, courseRuns: { ...p!.courseRuns, [theme]: fn(fresh && prev.done.length >= ids.length ? { ...prev, done: [], solved: 0 } : prev) } };
      });
    onRun({
      title: `Your course: ${name}`,
      subtitle: `${ids.length - left.length + 1} of ${ids.length}`,
      showMotif: motifByTheme(theme),
      build: () => inOrder(left),
      onResult: (r) => {
        saveRun((prev) => {
          const done = prev.done.includes(r.id) ? prev.done : [...prev.done, r.id];
          const complete = ids.every((id) => done.includes(id));
          return { done, solved: prev.solved + (r.solved ? 1 : 0), passes: prev.passes + (complete && !prev.done.includes(r.id) ? 1 : 0) };
        });
        if (!r.solved) update((p) => ({ ...p!, courseReviews: addMisses(p!.courseReviews ?? {}, [r.id]) }));
      },
      onComplete: (results) => {
        const solved = results.filter((r) => r.solved).length;
        return [`${solved} of ${results.length} at the first try. The chapter is done; the next time starts a new pass. Misses come back in your course reviews.`];
      },
    });
  };

  const courseDue = useMemo(() => dueReviews({ ...progress, reviews: progress.courseReviews ?? {} }), [progress]);
  const runCourseReviews = () => {
    const ids = courseDue.slice(0, 30);
    onRun({
      title: 'Review: your courses',
      subtitle: 'Positions from your courses you missed, back after a pause',
      build: () => inOrder(ids),
      onResult: (r) => update((p) => ({ ...p!, courseReviews: reviewResult(p!.courseReviews ?? {}, r.id, r.solved) })),
      onComplete: (results) => [`${results.filter((r) => r.solved).length} of ${results.length} right.`],
    });
  };

  const runCourseTest = (t: { id: string; title: string; source: string; ids: string[] }) => {
    onRun({
      title: `Test: ${t.title}`,
      subtitle: t.source,
      resumeKey: `ctest:${t.id}`,
      build: () => inOrder(t.ids),
      onComplete: (results) => {
        const share = results.filter((r) => r.solved).length / results.length;
        update((p) => {
          const prev = p!.courseTests?.[t.id];
          const misses = results.filter((r) => !r.solved).map((r) => r.id);
          return {
            ...p!,
            courseTests: { ...p!.courseTests, [t.id]: { runs: (prev?.runs ?? 0) + 1, last: share, best: Math.max(prev?.best ?? 0, share) } },
            courseReviews: addMisses(p!.courseReviews ?? {}, misses),
          };
        });
        return [`${Math.round(share * 100)}% at the first try${share >= 0.8 ? ' — passed.' : '. 80% is the aim; the misses come back for review.'}`];
      },
    });
  };

  const runReviews = () => {
    const ids = due.slice(0, 30);
    onRun({
      title: 'Review',
      subtitle: 'Puzzles you missed, back after a pause',
      build: () => inOrder(ids),
      onResult: (r) => update((p) => ({ ...p!, reviews: reviewResult(p!.reviews, r.id, r.solved) })),
      onComplete: (results) => [`${results.filter((r) => r.solved).length} of ${results.length} right. Right ones come back later and later; after a two-week gap they leave the queue.`],
    });
  };

  const stepLabel = (mod: Module) => {
    const step = moduleStep(mod, progress.modules[mod.id]);
    if (step.phase === 'learn') return `Learn · ${step.motif.name}`;
    if (step.phase === 'woodpecker') return `Woodpecker · cycle ${progress.modules[mod.id]?.wood?.cycle ?? 1}`;
    if (step.phase === 'done') return 'Done';
    return PHASE_INFO[step.phase].title;
  };

  const ratingDelta = progress.history.length > 1 ? progress.rating - progress.history[Math.max(0, progress.history.length - 11)] : 0;

  const outdated = courses().filter(needsReimport);
  return (
    <div className="stack" style={{ gap: 22 }}>
      {outdated.length > 0 && (
        <div className="feedback bad small row wrap" style={{ gap: 10, alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 200 }}>
            {outdated.map((c) => c.name).join(', ')}: imported with an older version on this device, so some puzzles start with the opponent’s
            mistake. Import the file again under Your material; chapters and scores stay.
          </span>
          <button className="btn sm primary" onClick={() => setTab('courses')}>
            Your material
          </button>
        </div>
      )}
      <section className="card card-pad stack eg-hero">
        <div className="eg-hero-top">
          <div className="stack" style={{ gap: 6, flex: '1 1 280px' }}>
            <div className="studio-overline">TACTICS RATING</div>
            <div className="eg-score">
              <b>{progress.rating}</b>
              <span className="muted">
                {progress.rated ? `${progress.rated} rated puzzles` : 'start rating'}
                {ratingDelta ? ` · ${ratingDelta > 0 ? '+' : ''}${ratingDelta} lately` : ''}
              </span>
            </div>
            <Sparkline values={progress.history} />
          </div>
          <div className="stat-row eg-stats">
            <div className="stat" title="Modules completed">
              <b style={{ color: 'var(--mine)' }}>{MODULES.filter((m) => moduleStep(m, progress.modules[m.id]).phase === 'done').length}</b>
              <span>of {MODULES.length} modules</span>
            </div>
            <div className="stat" title="Missed puzzles waiting for review">
              <b style={{ color: due.length ? 'var(--due)' : undefined }}>{due.length}</b>
              <span>to review</span>
            </div>
            <div className="stat" title="Missed puzzles in the queue, due later">
              <b>{Object.keys(progress.reviews).length}</b>
              <span>in the queue</span>
            </div>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 10 }}>
          <button className={`btn ${due.length ? 'primary' : ''}`} disabled={!due.length} onClick={runReviews}>
            <Icon name="train" size={16} /> {due.length ? `Review (${Math.min(due.length, 30)})` : 'Nothing to review'}
          </button>
          {next ? (
            <button className={`btn ${due.length ? '' : 'primary'}`} onClick={() => runStep(next)}>
              <Icon name="next" size={16} /> Continue: {next.title.split(':')[0]} · {stepLabel(next)}
            </button>
          ) : (
            (() => {
              // Every module done in its round: the next round starts with the module that is furthest behind.
              const mod = [...MODULES].sort((a, b) => roundOf(progress.modules[a.id]) - roundOf(progress.modules[b.id]))[0];
              return mod ? (
                <button className={`btn ${due.length ? '' : 'primary'}`} onClick={() => newRound(mod)}>
                  <Icon name="next" size={16} /> Round {roundOf(progress.modules[mod.id]) + 1}: {mod.title.split(':')[0]} at {progress.rating}
                </button>
              ) : null;
            })()
          )}
        </div>
        <div className="small muted">
          <button
            className="link-button"
            onClick={() => {
              const v = Number(prompt('Set your tactics rating (600–2800). Your progress stays.', String(progress.rating)));
              if (v >= 600 && v <= 2800) update((p) => ({ ...p!, rating: Math.round(v), history: [...p!.history, Math.round(v)].slice(-60) }));
            }}
          >
            Change the rating
          </button>
          {' · '}Rating only moves on puzzles you see for the first time (repeats in cycles and reviews do not count). Sets are made around it: Learn {PHASES.learn.offset}, Mix {PHASES.mix.offset}, Combine at your rating.
        </div>
      </section>

      <section className="stack" style={{ gap: 12 }}>
        <div className="studio-section-heading">
          <div>
            <h2>The path</h2>
            <span>
              Each module: learn the motifs one by one → mix them → combine them → three woodpecker cycles of {PHASES.woodpecker.size}. Then a new round
              of that module, at your rating of that moment.
            </span>
          </div>
        </div>
        <div className="stack" style={{ gap: 12 }}>
          {MODULES.map((mod, i) => (
            <ModuleCard
              key={mod.id}
              index={i + 1}
              mod={mod}
              st={progress.modules[mod.id]}
              open={openModule === mod.id}
              current={next?.id === mod.id}
              onToggle={() => setOpenModule(openModule === mod.id ? null : mod.id)}
              onLearn={(m) => runLearn(mod, m)}
              onMix={() => runMix(mod)}
              onCombine={() => runCombine(mod)}
              rating={progress.rating}
              onNewRound={() => newRound(mod)}
              onWood={() => runModuleWood(mod)}
              onContinue={() => runStep(mod)}
              stepLabel={stepLabel(mod)}
            />
          ))}
        </div>
      </section>

      <CourseBonus runs={progress.courseRuns} due={courseDue.length} queued={Object.keys(progress.courseReviews ?? {}).length} onOwn={runOwn} onReview={runCourseReviews} />

      {courseTests.length > 0 && (
        <section className="stack" style={{ gap: 12 }}>
          <div className="studio-section-heading">
            <div>
              <h2>Tests from your courses</h2>
              <span>Mixed positions, the motif not named: as in a game. Passed at 80%.</span>
            </div>
          </div>
          <div className="eg-sections">
            {courseTests.map((t) => {
              const sc = progress.courseTests?.[t.id];
              return (
                <div key={t.id} className={`card card-pad stack eg-section ${sc && sc.best >= 0.8 ? 'done' : ''}`}>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3>{t.title}</h3>
                      <div className="small muted">
                        {t.ids.length} positions · {t.source}
                      </div>
                    </div>
                    <span className="eg-pct">{sc ? `${Math.round(sc.best * 100)}%` : '–'}</span>
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => runCourseTest(t)}>
                      <Icon name="play" size={13} /> {sc ? `Again (last ${Math.round(sc.last * 100)}%)` : 'Take the test'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="stack" style={{ gap: 12 }}>
        <div className="studio-section-heading">
          <div>
            <h2>Own sets</h2>
            <span>Pick motifs, a rating and a number of cycles: a woodpecker set of your own.</span>
          </div>
          <button className="btn sm" onClick={() => setShowCustom((x) => !x)}>
            <Icon name="plus" size={14} /> New set
          </button>
        </div>
        {showCustom && (
          <CustomSetForm
            rating={progress.rating}
            onCreate={(set) => {
              update((p) => ({ ...p!, custom: [...p!.custom, set] }));
              setShowCustom(false);
            }}
          />
        )}
        {progress.custom.length === 0 && !showCustom && <div className="small muted">No own sets yet.</div>}
        <div className="eg-sections">
          {progress.custom.map((set) => (
            <CustomSetCard
              key={set.id}
              set={set}
              onRun={() =>
                runWood(set.name, 'Own set', set.ids, set.wood, (fn) =>
                  update((p) => ({ ...p!, custom: p!.custom.map((c) => (c.id === set.id ? { ...c, wood: fn(c.wood) } : c)) })),
                )
              }
              onDelete={() => update((p) => ({ ...p!, custom: p!.custom.filter((c) => c.id !== set.id) }))}
            />
          ))}
        </div>
      </section>

      <details className="card card-pad eg-howto">
        <summary>
          <b>Why it is built this way</b>
        </summary>
        <div className="stack small" style={{ gap: 8, marginTop: 10 }}>
          <p>
            <b>Learn</b> is blocked practice: one motif, named, a little below your rating. While a pattern is new, focused practice with a high
            success rate (around 85%) builds it fastest.
          </p>
          <p>
            <b>Mix</b> is interleaving: the motifs shuffled and unnamed, and you name the motif afterwards. It feels harder and scores lower than
            blocked practice, but it is what teaches you to <i>recognise</i> which pattern you are in — the skill a game asks for. The evidence comes
            mostly from maths and category learning; for chess it is the best guess we have.
          </p>
          <p>
            <b>Combine</b>: puzzles in which two or more motifs work together, at your own rating — real combinations.
          </p>
          <p>
            <b>Woodpecker</b> (Smith &amp; Tikkanen): the same collection again and again, faster each time, until you see the solutions at once.
            Strong players recognise thousands of patterns rather than calculating everything; repetition is how they get there.
          </p>
          <p>
            <b>Review</b>: every puzzle you miss comes back after a night, then after 3, 7 and 14 days (spaced retrieval). Retrieving something just
            before you would forget it is the most reliable way to keep it.
          </p>
        </div>
      </details>
    </div>
  );
}

type WoodLike = CustomSet['wood'] | undefined;

function ModuleCard(props: {
  index: number;
  mod: Module;
  st: ModuleState | undefined;
  open: boolean;
  current: boolean;
  stepLabel: string;
  onToggle: () => void;
  onLearn: (m: Motif) => void;
  onMix: () => void;
  onCombine: () => void;
  rating: number;
  onNewRound: () => void;
  onWood: () => void;
  onContinue: () => void;
}) {
  const { index, mod, st, open, current, stepLabel } = props;
  const pct = moduleProgress(mod, st);
  const step = moduleStep(mod, st);
  const learned = mod.motifs.every((m) => st?.learn[m.theme]?.passed);
  const collection = moduleCollection(mod, st).length;
  const round = roundOf(st);
  const woodSize = Math.max(collection, PHASES.woodpecker.size);
  return (
    <div className={`card card-pad stack eg-section ${step.phase === 'done' ? 'done' : ''}`}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3>
            {index}. {mod.title}
            {round > 1 || st?.past?.length ? <span className="tc-round"> · round {round}</span> : null}
          </h3>
          <div className="small muted">{mod.lead}</div>
          {st?.startRating ? (
            <div className="small faint">
              {round > 1 ? `Round ${round}` : 'This round'} started at {st.startRating}
              {st.past?.length ? ` · before: ${st.past.map((r) => `round ${r.round} ${r.start}→${r.end}`).join(', ')}` : ''}
            </div>
          ) : null}
        </div>
        <span className="eg-pct">{step.phase === 'done' ? '✓' : `${Math.round(pct * 100)}%`}</span>
      </div>
      <div className="progress">
        <div style={{ width: `${pct * 100}%` }} />
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {step.phase !== 'done' ? (
          <button className={`btn sm ${current ? 'primary' : ''}`} onClick={props.onContinue}>
            <Icon name="play" size={13} /> {stepLabel}
          </button>
        ) : (
          <button className="btn sm primary" onClick={props.onNewRound} title="New Learn, Mix, Combine and woodpecker sets at your rating now; this round is kept in the history">
            <Icon name="next" size={13} /> Start round {round + 1} at {props.rating}
          </button>
        )}
        <button className="btn sm ghost" onClick={props.onToggle} aria-expanded={open}>
          {open ? 'Hide the steps' : 'All steps'}
        </button>
      </div>
      {open && (
        <div className="tc-steps">
          <div className="tc-step">
            <div className="tc-step-head">
              <b>1. {PHASE_INFO.learn.title}</b>
              <span className="small muted">{PHASES.learn.pass} of {PHASES.learn.size} per motif</span>
            </div>
            <div className="tc-motifs">
              {mod.motifs.map((m) => {
                const ph = st?.learn[m.theme];
                return (
                  <button key={m.theme} className={`tc-motif ${ph?.passed ? 'passed' : ph?.runs ? 'tried' : ''}`} onClick={() => props.onLearn(m)} title={m.lookFor}>
                    <span className={`eg-dot ${ph?.passed ? 'mastered' : ph?.runs ? 'learning' : 'new'}`} />
                    {m.name}
                    {ph?.runs ? <span className="faint"> {Math.round(ph.best * 100)}%</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
          <PhaseRow n={2} title={PHASE_INFO.mix.title} detail={`${PHASES.mix.size} puzzles, name the motif · ${Math.round(PHASES.mix.pass * 100)}%`} ph={st?.mix} locked={!learned} onRun={props.onMix} extra={st?.mix?.motifLast !== undefined ? `motifs named ${Math.round((st.mix.motifLast ?? 0) * 100)}%` : undefined} />
          <PhaseRow n={3} title={PHASE_INFO.combine.title} detail={`${PHASES.combine.size} combinations · ${Math.round(PHASES.combine.pass * 100)}%`} ph={st?.combine} locked={!st?.mix?.passed} onRun={props.onCombine} />
          <div className="tc-step">
            <div className="tc-step-head">
              <b>4. {PHASE_INFO.woodpecker.title}</b>
              <span className="small muted">
                {woodSize} puzzles × {PHASES.woodpecker.cycles} cycles · {Math.round(PHASES.woodpecker.pass * 100)}% in the last
              </span>
            </div>
            <WoodRow wood={st?.wood} total={st?.wood ? collection : woodSize} locked={!st?.combine?.passed} onRun={props.onWood} />
          </div>
          <div className="small muted">{PHASE_INFO[step.phase === 'done' ? 'woodpecker' : step.phase].why}</div>
        </div>
      )}
    </div>
  );
}

/** Your courses as bonus practice: each motif in the author's order, its pages to read, reviews of what you missed. */
function CourseBonus({ runs, due, queued, onOwn, onReview }: { runs?: Record<string, CourseRun>; due: number; queued: number; onOwn: (theme: string, name: string) => void; onReview: () => void }) {
  const chapters = courseTacticChapters();
  if (!chapters.length) return null;
  return (
    <section className="stack" style={{ gap: 12 }}>
      <div className="studio-section-heading">
        <div>
          <h2>Your courses</h2>
          <span>Bonus practice, outside the path: each motif in the author’s order, with the author’s text afterwards. It does not change your rating.</span>
        </div>
        <button className={`btn sm ${due ? 'primary' : ''}`} disabled={!due} onClick={onReview}>
          <Icon name="train" size={14} /> {due ? `Review (${Math.min(due, 30)})` : queued ? `${queued} in review` : 'Nothing to review'}
        </button>
      </div>
      <div className="tc-motifs">
        {chapters.map((c) => {
          const total = courseTacticIds(c.theme).length;
          const done = Math.min(total, runs?.[c.theme]?.done.length ?? 0);
          if (!total) return null;
          return (
            <button key={c.theme} className="tc-motif" onClick={() => onOwn(c.theme, c.name)} title={done && done < total ? 'Goes on where you stopped' : c.source}>
              <span className={`eg-dot ${runs?.[c.theme]?.passes ? 'mastered' : done ? 'learning' : 'new'}`} />
              {c.name} · {done && done < total ? `${done}/${total}` : total}
              {runs?.[c.theme]?.passes ? <span className="faint"> ✓{runs[c.theme].passes > 1 ? `×${runs[c.theme].passes}` : ''}</span> : null}
            </button>
          );
        })}
      </div>
      {chapters.some((c) => courseTacticLessons(c.theme).length) && (
        <details className="card card-pad">
          <summary className="small">
            <b>Pages to read</b> · {chapters.reduce((n, c) => n + courseTacticLessons(c.theme).length, 0)}
          </summary>
          <div className="stack" style={{ gap: 6, marginTop: 8 }}>
            {chapters.flatMap((c) =>
              courseTacticLessons(c.theme).map((l) => <CourseNotes key={l.id} title={`${c.name}: ${l.title}`} source={l.source} fen={l.fen} sans={l.sans ?? []} notes={l.notes} open={false} />),
            )}
          </div>
        </details>
      )}
    </section>
  );
}

function PhaseRow({ n, title, detail, ph, locked, onRun, extra }: { n: number; title: string; detail: string; ph?: { runs: number; best: number; last: number; passed: boolean }; locked: boolean; onRun: () => void; extra?: string }) {
  return (
    <div className="tc-step">
      <div className="tc-step-head">
        <b>
          {n}. {title}
        </b>
        <span className="small muted">{detail}</span>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        <span className={`eg-dot ${ph?.passed ? 'mastered' : ph?.runs ? 'learning' : 'new'}`} />
        <span className="small">
          {ph?.passed ? `passed · best ${Math.round(ph.best * 100)}%` : ph?.runs ? `last ${Math.round(ph.last * 100)}%` : locked ? 'after the step before' : 'not started'}
          {extra ? ` · ${extra}` : ''}
        </span>
        <span className="spacer" />
        <button className="btn sm" onClick={onRun} title={locked ? 'You can start it now, but the step before comes first on the path' : undefined}>
          {ph?.runs ? 'Again' : 'Start'}
        </button>
      </div>
    </div>
  );
}

function WoodRow({ wood, total, locked, onRun }: { wood: WoodLike; total: number; locked: boolean; onRun: () => void }) {
  const target = wood ? woodTarget(wood) : null;
  return (
    <div className="stack" style={{ gap: 6 }}>
      {wood?.done.map((c, i) => (
        <div key={i} className="row small" style={{ gap: 8 }}>
          <span className={`eg-dot ${c.correct / c.total >= PHASES.woodpecker.pass ? 'mastered' : 'learning'}`} />
          <span>
            Cycle {i + 1}: {Math.round((c.correct / c.total) * 100)}% · {fmt(c.ms)}
          </span>
        </div>
      ))}
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="small">
          {woodMastered(wood) ? 'Mastered — more cycles keep it sharp.' : total === 0 ? 'The collection is made in the steps before.' : `Cycle ${wood?.cycle ?? 1}: ${wood?.pos ?? 0} of ${total} done`}
          {target && !woodMastered(wood) ? ` · target ${fmt(target)}` : ''}
        </span>
        <span className="spacer" />
        <button className="btn sm" disabled={total === 0} onClick={onRun} title={locked ? 'Comes after Combine on the path' : undefined}>
          {wood?.pos ? 'Go on' : 'Start'} ({WOOD_CHUNK})
        </button>
      </div>
    </div>
  );
}

function CustomSetForm({ rating, onCreate }: { rating: number; onCreate: (s: CustomSet) => void }) {
  const [themes, setThemes] = useState<string[]>([]);
  const [r, setR] = useState(rating);
  const [size, setSize] = useState(50);
  const [cycles, setCycles] = useState(5);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (t: string) => setThemes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));

  const create = async () => {
    if (!themes.length) return;
    setBusy(true);
    setError(null);
    try {
      const per = Math.ceil(size / themes.length);
      const exclude = new Set<string>();
      const groups: TPuzzle[][] = [];
      for (const t of themes) {
        const ps = await pickPuzzles({ theme: t, rating: r, count: per, exclude, spread: 150 });
        ps.forEach((x) => exclude.add(x.id));
        groups.push(ps);
      }
      const ids = interleave(groups)
        .slice(0, size)
        .map((x) => x.id);
      const label = name.trim() || themes.map((t) => allMotifs().find((m) => m.theme === t)?.name ?? t).join(', ');
      onCreate({ id: `set-${Date.now().toString(36)}`, name: label, themes, rating: r, cycles, ids, wood: newWood(), createdAt: Date.now() });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card card-pad stack">
      <div className="stack" style={{ gap: 6 }}>
        <b>Motifs</b>
        <div className="tc-motifs">
          {[...allMotifs().filter((m) => !m.course), { theme: 'mix', name: 'Anything (healthy mix)', lookFor: '' }, { theme: 'mateIn3', name: 'Mate in 3', lookFor: '' }, { theme: 'endgame', name: 'Endgame', lookFor: '' }].map((m) => (
            <button key={m.theme} className={`tc-motif ${themes.includes(m.theme) ? 'passed' : ''}`} onClick={() => toggle(m.theme)}>
              {themes.includes(m.theme) ? '✓ ' : ''}
              {m.name}
            </button>
          ))}
        </div>
      </div>
      <div className="row wrap" style={{ gap: 14 }}>
        <label className="stack small" style={{ gap: 4 }}>
          Average rating
          <input className="input" type="number" min={600} max={2800} step={50} value={r} onChange={(e) => setR(Number(e.target.value) || rating)} style={{ width: 110 }} />
        </label>
        <label className="stack small" style={{ gap: 4 }}>
          Puzzles
          <select className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {[20, 50, 100, 150].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="stack small" style={{ gap: 4 }}>
          Cycles
          <select className="input" value={cycles} onChange={(e) => setCycles(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="stack small" style={{ gap: 4, flex: 1, minWidth: 160 }}>
          Name (optional)
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pins and skewers" />
        </label>
      </div>
      {error && <div className="feedback bad">{error}</div>}
      <div className="row">
        <button className="btn primary" disabled={!themes.length || busy} onClick={() => void create()}>
          {busy ? 'Fetching puzzles…' : 'Make the set'}
        </button>
      </div>
    </div>
  );
}

function CustomSetCard({ set, onRun, onDelete }: { set: CustomSet; onRun: () => void; onDelete: () => void }) {
  const done = set.wood.done.length >= set.cycles;
  return (
    <div className={`card card-pad stack eg-section ${done ? 'done' : ''}`}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3>{set.name}</h3>
          <div className="small muted">
            {set.ids.length} puzzles · around {set.rating} · {set.cycles} cycles
          </div>
        </div>
        <span className="eg-pct">{done ? '✓' : `${set.wood.done.length}/${set.cycles}`}</span>
      </div>
      <WoodRow wood={set.wood} total={set.ids.length} locked={false} onRun={onRun} />
      <div className="row">
        <span className="spacer" />
        <button
          className="btn sm ghost"
          onClick={() => {
            if (confirm(`Delete “${set.name}”?`)) onDelete();
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const v = values.slice(-40);
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = Math.max(20, max - min);
  const pts = v.map((x, i) => `${(i / (v.length - 1)) * 200},${36 - ((x - min) / span) * 32}`).join(' ');
  return (
    <svg className="tc-spark" viewBox="0 0 200 40" preserveAspectRatio="none" aria-label="Rating trend">
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
