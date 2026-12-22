import {
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useId,
  useState,
} from "react";
import { AnalysisPill } from "./components/AnalysisPill";
import { ErrorBoundary, ViewNotLoaded } from "./components/ErrorBoundary";
import { Footer } from "./components/Footer";
import { HomeView } from "./components/HomeView";
import { useHomeProto, useProtoShell } from "./components/homePrototype/state";
import { Icon, type IconName } from "./components/Icon";
import { LegacyImportPrompt } from "./components/LegacyImport";
import {
  SaveIndicator,
  SyncBanner,
  UpdateBanner,
} from "./components/SaveIndicator";
import { TrainView } from "./components/TrainView";
import { WhatsNew } from "./components/WhatsNew";
import { WorkspaceHeader } from "./components/WorkspaceHeader";
import { setAppearance, useAppearance } from "./lib/appearance";
import { markVersionSeen } from "./lib/changelog";
import { loadCourses } from "./lib/courses/courses";
import { googleClientId, preloadGoogle } from "./lib/drive";
import { focusOnMount } from "./lib/focus";
import { useKey } from "./lib/hooks";
import { type MessageKey, t, useLang } from "./lib/i18n";
import { activeRep, PROFILE_COLORS, useApp, type View } from "./lib/store";
import { connectDrive, reconnectMessage, syncNow, useSync } from "./lib/sync";
import { useTodayPlan } from "./lib/today";

// The views most visits never open load their code when first opened, so it is not in the first load (#7). Overview,
// Train and the first start are what a visit opens with, so they stay in it.
const onOpen = <P extends object>(load: () => Promise<ComponentType<P>>) =>
  lazy(() =>
    load().then(
      (view) => ({ default: view }),
      (cause) => {
        throw new ViewNotLoaded(cause);
      },
    ),
  );
const AboutView = onOpen(() =>
  import("./components/AboutView").then((m) => m.AboutView),
);
const AuditView = onOpen(() =>
  import("./components/AuditView").then((m) => m.AuditView),
);
const BuildView = onOpen(() =>
  import("./components/BuildView").then((m) => m.BuildView),
);
const GamesView = onOpen(() =>
  import("./components/GamesView").then((m) => m.GamesView),
);
const PlayView = onOpen(() =>
  import("./components/PlayView").then((m) => m.PlayView),
);
const SettingsView = onOpen(() =>
  import("./components/SettingsView").then((m) => m.SettingsView),
);
const SkillsView = onOpen(() =>
  import("./components/SkillsView").then((m) => m.SkillsView),
);
const TreeView = onOpen(() =>
  import("./components/TreeView").then((m) => m.TreeView),
);

const NAV: {
  view: View;
  label: MessageKey;
  icon: IconName;
  needsRep: boolean;
}[] = [
  { view: "home", label: "nav.home", icon: "home", needsRep: false },
  { view: "train", label: "nav.train", icon: "train", needsRep: false },
  { view: "build", label: "nav.build", icon: "board", needsRep: true },
  { view: "tree", label: "nav.tree", icon: "tree", needsRep: true },
  { view: "play", label: "nav.play", icon: "play", needsRep: false },
  { view: "skills", label: "nav.skills", icon: "target", needsRep: false },
  { view: "games", label: "nav.games", icon: "games", needsRep: false },
  { view: "audit", label: "nav.audit", icon: "audit", needsRep: true },
];

const goHome = () => useApp.getState().setView("home");

/** PROTOTYPE: loaded only in development. */
const HomePrototype = import.meta.env.DEV
  ? lazy(() =>
      import("./components/homePrototype/HomePrototype").then((m) => ({
        default: m.HomePrototype,
      })),
    )
  : null;

export function App() {
  useLang();
  const loaded = useApp((s) => s.loaded);
  const hasProfiles = useApp((s) => s.data.profiles.length > 0);
  const view = useApp((s) => s.view);
  const rep = useApp(activeRep);
  const toast = useApp((s) => s.toast);
  const toastAction = toast?.action;
  const trainDeck = useApp((s) => s.trainDeck);
  const { undoLast, redoLast, hideToast } = useApp.getState();

  useKey((e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "z" && !e.shiftKey) undoLast();
    else if (
      e.key.toLowerCase() === "y" ||
      (e.key.toLowerCase() === "z" && e.shiftKey)
    )
      redoLast();
    else return;
    e.preventDefault();
  }, []);

  // Your own imported courses (kept on this device) join the training track.
  useEffect(() => {
    void loadCourses();
  }, []);

  // The app, and each screen it changes to, starts at its top, not where the page was scrolled to.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    return useApp.subscribe((s, prev) => {
      if (s.view !== prev.view) window.scrollTo({ top: 0 });
    });
  }, []);

  // #about opens the About page, so it can be linked to; the address follows while it is open.
  useEffect(() => {
    const fromHash = () => {
      if (location.hash === "#about") useApp.getState().setView("about");
    };
    fromHash();
    addEventListener("hashchange", fromHash);
    return () => removeEventListener("hashchange", fromHash);
  }, []);
  useEffect(() => {
    const want = view === "about" ? "#about" : "";
    if (location.hash !== want && (want || location.hash === "#about"))
      history.replaceState(
        null,
        "",
        location.pathname + location.search + want,
      );
  }, [view]);

  const proto = useHomeProto((s) => s.on);
  const shell = useProtoShell();
  if (!loaded) return null;
  // Second child of both screens, with one key: the first import adds a player, which swaps onboarding for the main
  // screen, and its dialog must stay mounted until the import is saved (#28).
  const legacyPrompt = <LegacyImportPrompt key="legacy-import" />;
  if (!hasProfiles) {
    if (view !== "about")
      return (
        <>
          <Onboarding />
          {legacyPrompt}
        </>
      );
    return (
      <div className="app">
        <main>
          <ErrorBoundary onReset={goHome}>
            <Suspense fallback={<ViewLoading />}>
              <AboutView standalone />
            </Suspense>
          </ErrorBoundary>
        </main>
        <Footer />
      </div>
    );
  }

  // PROTOTYPE: ?variant= swaps Home for a throwaway layout, in development only.
  const Home = proto && HomePrototype ? HomePrototype : HomeView;

  // The views that need a repertoire (`needsRep` in NAV) fall through to home without one.
  let content: ReactNode;
  if (view === "build" && rep) content = <BuildView key={rep.id} />;
  else if (view === "tree" && rep) content = <TreeView key={rep.id} />;
  // Today's session goes from repertoire to repertoire (selecting each), so it must not start over when the selection changes.
  else if (view === "train")
    content = (
      <TrainView key={trainDeck === "today" ? "today" : (rep?.id ?? "none")} />
    );
  else if (view === "games") content = <GamesView />;
  else if (view === "audit" && rep) content = <AuditView key={rep.id} />;
  else if (view === "play") content = <PlayView />;
  else if (view === "skills") content = <SkillsView />;
  else if (view === "settings") content = <SettingsView />;
  else if (view === "about") content = <AboutView />;
  else content = <Home />;
  content = <Suspense fallback={<ViewLoading />}>{content}</Suspense>;

  return (
    <>
      <div className={shell ? "app hp-shell" : "app"}>
        <TopBar />
        <UpdateBanner />
        <SyncBanner />
        <main>
          <ErrorBoundary key={view} onReset={goHome}>
            {view === "build" ||
            view === "train" ||
            view === "tree" ||
            view === "play" ||
            view === "skills" ||
            view === "games" ||
            view === "audit" ||
            view === "settings" ? (
              <div className={`studio-workspace studio-workspace-${view}`}>
                <WorkspaceHeader view={view} rep={rep} />
                {content}
              </div>
            ) : (
              content
            )}
          </ErrorBoundary>
        </main>
        <Footer />
        <WhatsNew />
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
            {toastAction && (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  toastAction.run();
                  hideToast();
                }}
              >
                {toastAction.label}
              </button>
            )}
            <button
              type="button"
              className="btn sm icon ghost"
              style={{ color: "inherit", border: 0 }}
              onClick={hideToast}
              aria-label={t("top.close")}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        )}
      </div>
      {legacyPrompt}
    </>
  );
}

/** In a view's place while its code arrives: the indeterminate bar Skills shows while fetching, under a quiet line. It
 *  fades in after a moment (studio.css), so a load from the cache shows nothing. */
function ViewLoading() {
  useLang();
  return (
    <div className="view-loading" role="status">
      <div className="muted">{t("nav.loading")}</div>
      <div className="progress tc-indeterminate" aria-hidden="true">
        <div />
      </div>
    </div>
  );
}

function SyncButton() {
  useLang();
  const status = useSync((s) => s.status);
  const error = useSync((s) => s.error);
  const setView = useApp((s) => s.setView);
  const showToast = useApp((s) => s.showToast);
  if (status === "unconfigured" || status === "off") return null;
  const color =
    status === "synced"
      ? "var(--mine)"
      : status === "error"
        ? "var(--gap)"
        : status === "syncing"
          ? "var(--accent)"
          : "var(--due)";
  const title =
    status === "synced"
      ? t("sync.synced")
      : status === "syncing"
        ? t("sync.syncing")
        : status === "pending"
          ? t("sync.pending")
          : status === "needs-auth"
            ? t("sync.needsAuth")
            : t("sync.error", { error: error ?? "" });
  const click = () => {
    if (status === "needs-auth") void reconnectMessage().then(showToast);
    else if (status === "error") setView("settings");
    else syncNow();
  };
  return (
    <button
      type="button"
      className="btn icon ghost"
      onClick={click}
      title={title}
      style={{ color }}
    >
      <Icon name={status === "syncing" ? "refresh" : "cloud"} />
    </button>
  );
}

function TopBar() {
  useLang();
  const appearance = useAppearance();
  const data = useApp((s) => s.data);
  const view = useApp((s) => s.view);
  const rep = useApp(activeRep);
  const canUndo = useApp((s) => s.undo.length > 0);
  const canRedo = useApp((s) => s.redo.length > 0);
  const { setView, setTrainDeck, setActiveProfile, undoLast, redoLast } =
    useApp.getState();

  // The same number as on the Overview and in today's session.
  const planned = useTodayPlan().total;
  const shell = useProtoShell();
  const due = shell?.due ?? planned;
  const noRep = shell?.noRep ?? !rep;

  return (
    <header className="topbar">
      {/* Left: identity, selection and navigation. It wraps onto a second line on narrow screens. */}
      <div className="topbar-left">
        <div
          className="brand studio-brand"
          role="img"
          aria-label="Repertoire 2 — original chess knight and laurel"
        >
          <img
            className="studio-brand-original"
            src={`${import.meta.env.BASE_URL}brand-lockup-v2.svg?v=round-b`}
            alt=""
            width="248"
            height="77"
          />
          <div className="studio-brand-compact" aria-hidden="true">
            <img
              className="studio-brand-knight studio-knight-light"
              src={`${import.meta.env.BASE_URL}brand-knight.svg?v=round-b`}
              alt=""
              width="48"
              height="48"
            />
            <img
              className="studio-brand-knight studio-knight-dark"
              src={`${import.meta.env.BASE_URL}brand-knight.svg?v=brand3`}
              alt=""
              width="48"
              height="48"
            />
            <span>Repertoire 2</span>
          </div>
        </div>

        {data.profiles.length > 1 && (
          <div className="profile-switch">
            {data.profiles.map((p) => (
              <button
                type="button"
                key={p.id}
                className={`profile-pill ${p.id === data.activeProfileId ? "on" : ""}`}
                onClick={() => setActiveProfile(p.id)}
                title={p.name}
              >
                <span className="avatar" style={{ background: p.color }}>
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="pname">{p.name}</span>
              </button>
            ))}
          </div>
        )}

        <nav className="nav">
          {NAV.map((n) => (
            <button
              type="button"
              key={n.view}
              className={view === n.view ? "on" : ""}
              disabled={n.needsRep && noRep && !(shell && n.view === "build")}
              onClick={() => {
                // PROTOTYPE: without a repertoire, Build starts a new one.
                if (shell?.noRep && n.view === "build")
                  return useApp
                    .getState()
                    .showToast("Prototype: opens the New repertoire dialog.");
                if (n.view === "train") setTrainDeck("today");
                setView(n.view);
              }}
              title={
                shell && n.needsRep && noRep && n.view !== "build"
                  ? `${t(n.label)}: create a repertoire first`
                  : t(n.label)
              }
            >
              <Icon name={n.icon} size={16} />
              <span className="label">{t(n.label)}</span>
              {n.view === "train" && due > 0 && (
                <span className="badge due">{due}</span>
              )}
            </button>
          ))}
          <div className="studio-nav-spacer" aria-hidden="true" />
          <button
            type="button"
            className={
              view === "settings"
                ? "on studio-nav-settings"
                : "studio-nav-settings"
            }
            onClick={() => setView("settings")}
            title={t("nav.settings")}
          >
            <Icon name="settings" size={17} />
            <span className="label">{t("nav.settings")}</span>
          </button>
        </nav>
      </div>

      {/* Right: always visible, whatever the window width. */}
      <div className="topbar-right">
        <fieldset className="studio-appearance-toggle">
          <legend className="sr-only">{t("top.appearance")}</legend>
          <button
            type="button"
            className={appearance === "light" ? "on" : ""}
            title={t("top.light")}
            aria-label={t("top.light")}
            aria-pressed={appearance === "light"}
            onClick={() => setAppearance("light")}
          >
            <Icon name="sun" size={17} />
          </button>
          <button
            type="button"
            className={appearance === "auto" ? "on" : ""}
            title={t("top.auto")}
            aria-label={t("top.autoLabel")}
            aria-pressed={appearance === "auto"}
            onClick={() => setAppearance("auto")}
          >
            <Icon name="monitor" size={17} />
          </button>
          <button
            type="button"
            className={appearance === "dark" ? "on" : ""}
            title={t("top.dark")}
            aria-label={t("top.dark")}
            aria-pressed={appearance === "dark"}
            onClick={() => setAppearance("dark")}
          >
            <Icon name="moon" size={17} />
          </button>
        </fieldset>
        <AnalysisPill />
        <SaveIndicator />
        <SyncButton />
        <button
          type="button"
          className="btn icon ghost"
          disabled={!canUndo}
          onClick={undoLast}
          title={t("top.undo")}
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          className="btn icon ghost"
          disabled={!canRedo}
          onClick={redoLast}
          title={t("top.redo")}
        >
          <Icon name="redo" />
        </button>
        <button
          type="button"
          className={`btn icon topbar-settings ${view === "settings" ? "" : "ghost"}`}
          onClick={() => setView("settings")}
          title={t("nav.settings")}
          aria-label={t("nav.settings")}
        >
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}

const LEVELS: { label: MessageKey; ratings: number[]; rating: number }[] = [
  { label: "level.beginner", ratings: [0, 1000, 1200], rating: 1000 },
  { label: "level.club", ratings: [1400, 1600, 1800], rating: 1500 },
  { label: "level.strong", ratings: [1800, 2000, 2200], rating: 2000 },
];

/** A row of the first-start form; its id keys the row, so removing one keeps the others' fields and focus. */
const newPerson = () => ({ id: crypto.randomUUID(), name: "", level: 1 });

function Onboarding() {
  useLang();
  const { addProfile, setActiveProfile, showToast } = useApp.getState();
  // Someone new has nothing older to compare with: no "What's new" for them after they start.
  useEffect(() => markVersionSeen(), []);
  const [people, setPeople] = useState(() => [newPerson()]);
  const [loading, setLoading] = useState(false);
  const driveReady = !!googleClientId();
  const nameId = useId();

  const start = () => {
    const created = people
      .filter((p, i) => p.name.trim() || i === 0)
      .map((p, i) =>
        addProfile({
          name: p.name.trim() || t("start.me"),
          color: PROFILE_COLORS[i % PROFILE_COLORS.length],
          ratings: LEVELS[p.level].ratings,
          speeds: ["blitz", "rapid", "classical"],
          rating: LEVELS[p.level].rating,
        }),
      );
    setActiveProfile(created[0].id);
  };

  const loadFromDrive = async () => {
    setLoading(true);
    try {
      await connectDrive();
      if (!useApp.getState().data.profiles.length) showToast(t("start.noData"));
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const update = (
    id: string,
    patch: Partial<{ name: string; level: number }>,
  ) => setPeople((ps) => ps.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <div
      className="studio-onboarding"
      style={{
        minHeight: "100%",
        display: "grid",
        gridTemplateRows: "1fr auto",
        gridTemplateColumns: "minmax(0, 1fr)",
        padding: 16,
      }}
    >
      <div
        className="card card-pad stack"
        style={{
          width: "min(560px, 100%)",
          gap: 16,
          alignSelf: "center",
          justifySelf: "center",
        }}
      >
        <div className="row">
          <img
            className="studio-inline-brand"
            src={`${import.meta.env.BASE_URL}brand-transparent.svg?v=round-a`}
            alt="Repertoire 2"
            width="46"
            height="46"
          />
          <div>
            <h2 style={{ fontSize: 22 }}>{t("start.title")}</h2>
            <div className="muted">{t("start.lead")}</div>
          </div>
        </div>
        <div className="help">{t("start.help")}</div>
        {people.map((p, i) => (
          <div key={p.id} className="field">
            <label htmlFor={`${nameId}-${p.id}`}>
              {i === 0 ? t("start.yourName") : t("start.player", { n: i + 1 })}
            </label>
            <div className="row wrap">
              <input
                id={`${nameId}-${p.id}`}
                className="input"
                style={{ flex: "1 1 160px", minWidth: 0 }}
                placeholder={t("start.name")}
                value={p.name}
                ref={i === 0 ? focusOnMount : undefined}
                onChange={(e) => update(p.id, { name: e.target.value })}
              />
              <select
                className="input"
                style={{ minWidth: 0, maxWidth: "100%" }}
                value={p.level}
                onChange={(e) =>
                  update(p.id, { level: Number(e.target.value) })
                }
              >
                {LEVELS.map((l, j) => (
                  <option key={l.label} value={j}>
                    {t(l.label)}
                  </option>
                ))}
              </select>
              {i > 0 && (
                <button
                  type="button"
                  className="btn icon ghost"
                  title={t("start.remove")}
                  onClick={() =>
                    setPeople((ps) => ps.filter((x) => x.id !== p.id))
                  }
                >
                  <Icon name="x" size={16} />
                </button>
              )}
            </div>
          </div>
        ))}
        <div>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => setPeople((ps) => [...ps, newPerson()])}
          >
            <Icon name="plus" size={14} /> {t("start.addPlayer")}
          </button>
        </div>
        <div className="row wrap">
          <span className="help">{t("start.later")}</span>
          <span className="spacer" />
          <button type="button" className="btn primary" onClick={start}>
            {t("start.go")}
          </button>
        </div>
        {driveReady && (
          <div
            className="stack"
            style={{
              gap: 8,
              borderTop: "1px solid var(--border)",
              paddingTop: 14,
            }}
          >
            <div className="help">{t("start.otherDevice")}</div>
            <div>
              <button
                type="button"
                className="btn"
                disabled={loading}
                onPointerEnter={preloadGoogle}
                onFocus={preloadGoogle}
                onClick={loadFromDrive}
              >
                <Icon name="cloud" size={16} />{" "}
                {loading ? t("start.loading") : t("start.fromDrive")}
              </button>
            </div>
          </div>
        )}
      </div>
      <Footer className="site-footer static" />
    </div>
  );
}
