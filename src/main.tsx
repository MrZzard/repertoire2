import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { initAppearance } from "./lib/device/appearance";
import { applyBoardTheme } from "./lib/device/boardTheme";
import { initInstall } from "./lib/device/install";
import { initPersistence } from "./lib/device/persist";
import { initUpdateCheck } from "./lib/device/version";
import { loadGames } from "./lib/games/gamesStore";
import { loadTexts } from "./lib/i18n/i18n";
import { initExplorerFill } from "./lib/lichess/explorerFill";
import { completeLoginIfRedirected } from "./lib/lichess/lichess";
import { initLichessRatings } from "./lib/lichess/lichessRating";
import { takeOverDeviceResults } from "./lib/repertoire/checkResults";
import { loadData, useApp } from "./lib/storage/store";
import { initSync } from "./lib/storage/sync";
import "./styles/tokens.css";
import "./styles/styles.css";
import "./styles/studio.css";
import "./styles/workspace.css";
import "./styles/workspace-play.css";
import "./styles/workspace-games.css";
import "./styles/workspace-check.css";
import "./styles/workspace-settings.css";
import "./styles/workspace-build.css";
import "./styles/workspace-train.css";
import "./styles/workspace-tree.css";
import "./styles/workspace-motion.css";
import "./styles/endgames.css";
import "./styles/board-focus.css";
import "./styles/phone.css";

// Before anything else, so the browser's "can be installed" event is not missed.
initInstall();
initAppearance();
applyBoardTheme();

function render(screen: ReactNode) {
  const root = document.getElementById("root");
  if (!root) throw new Error("index.html has no #root element");
  createRoot(root).render(<StrictMode>{screen}</StrictMode>);
}

const stored = Promise.all([loadData(), loadGames()]);
loadTexts().then(
  () => {
    render(
      <ErrorBoundary onReset={() => useApp.getState().setView("home")}>
        <App />
      </ErrorBoundary>,
    );
    void stored.then(startServices);
  },
  () => render(<CouldNotStart />),
);

/** Instead of the app when the texts of its language did not arrive, so this one message is in plain English. Nothing
 *  has changed yet, so a plain reload loses nothing. */
function CouldNotStart() {
  return (
    <div
      lang="en"
      role="alert"
      style={{ maxWidth: 640, margin: "40px auto" }}
      className="card card-pad stack"
    >
      <h2>Repertoire 2 could not start</h2>
      <div className="muted">
        Part of the app did not arrive. Check your internet connection, then
        reload. What you saved on this device is still there.
      </div>
      <div className="row wrap">
        <button
          type="button"
          className="btn primary"
          onClick={() => location.reload()}
        >
          Reload
        </button>
      </div>
    </div>
  );
}

// Errors outside React rendering (e.g. in a worker or a promise) are shown as a message.
addEventListener("unhandledrejection", (e) => {
  const msg =
    e.reason instanceof Error ? e.reason.message : String(e.reason ?? "");
  if (msg) useApp.getState().showToast(`Error: ${msg}`);
});

/** Check results now live in the synced data: take over the ones the previous version kept on this device only, and
 *  drop those of repertoires that are gone. */
async function tidyCheckResults() {
  const old = await takeOverDeviceResults().catch(() => ({}));
  const { data, saveChecks } = useApp.getState();
  const ids = new Set(data.repertoires.map((r) => r.id));
  for (const [id, results] of Object.entries(old))
    if (ids.has(id) && !data.checks?.[id]) saveChecks(id, results);
  const checks = useApp.getState().data.checks;
  if (checks && Object.keys(checks).some((id) => !ids.has(id)))
    useApp.setState((s) => ({
      data: {
        ...s.data,
        checks: Object.fromEntries(
          Object.entries(checks).filter(([id]) => ids.has(id)),
        ),
      },
    }));
}

/** What runs beside the app once it is on screen and the stored data is read. */
function startServices() {
  initPersistence();
  void tidyCheckResults();
  initSync();
  initUpdateCheck();
  initLichessRatings();
  initExplorerFill();
  completeLoginIfRedirected()
    .then(
      (user) =>
        user && useApp.getState().showToast(`Connected to Lichess as ${user}`),
    )
    .catch((e) => useApp.getState().showToast((e as Error).message));
}
