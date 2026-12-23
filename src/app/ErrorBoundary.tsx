import { Component, type ErrorInfo, type ReactNode } from "react";
import { reloadForUpdate } from "../lib/device/version";
import { t } from "../lib/i18n/i18n";

interface Props {
  children: ReactNode;
  onReset?: () => void;
}

/** A view's code did not arrive: the connection dropped, or a deploy replaced the file while this tab was open. */
export class ViewNotLoaded extends Error {
  constructor(cause: unknown) {
    super("The code of a view did not load", { cause });
  }
}

/** In the place of a view whose code did not load. Only a reload can fetch it: React keeps the failed load, and after
 *  a deploy only the new version knows the file's new name. */
function NotLoaded({ onBack }: { onBack: () => void }) {
  return (
    <div
      role="alert"
      style={{ maxWidth: 640, margin: "40px auto" }}
      className="card card-pad stack"
    >
      <h2>{t("view.notLoaded")}</h2>
      <div className="muted">{t("view.notLoadedHelp")}</div>
      <div className="row wrap">
        <button
          type="button"
          className="btn primary"
          onClick={() => void reloadForUpdate()}
        >
          {t("eb.reload")}
        </button>
        <button type="button" className="btn" onClick={onBack}>
          {t("eb.back")}
        </button>
      </div>
    </div>
  );
}

/** Shows what went wrong instead of a blank page, with a way back. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("App error", error, info.componentStack);
  }

  back = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (error instanceof ViewNotLoaded) return <NotLoaded onBack={this.back} />;
    const details = `${error.name}: ${error.message}\n${(error.stack ?? "").split("\n").slice(0, 6).join("\n")}\n\n${navigator.userAgent}`;
    return (
      <div
        style={{ maxWidth: 640, margin: "40px auto" }}
        className="card card-pad stack"
      >
        <h2>{t("eb.title")}</h2>
        <div className="muted">{t("eb.text")}</div>
        <pre
          className="small"
          style={{
            whiteSpace: "pre-wrap",
            background: "var(--surface-2)",
            padding: 10,
            borderRadius: 8,
            overflow: "auto",
          }}
        >
          {details}
        </pre>
        <div className="row wrap">
          <button type="button" className="btn primary" onClick={this.back}>
            {t("eb.back")}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => location.reload()}
          >
            {t("eb.reload")}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => navigator.clipboard?.writeText(details)}
          >
            {t("eb.copy")}
          </button>
        </div>
      </div>
    );
  }
}
