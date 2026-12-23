import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { focusOnMount } from "../lib/util/focus";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const FIELD =
  'input:not([disabled]):not([type="hidden"]):not([type="file"]), select:not([disabled]), textarea:not([disabled])';

/** The controls of this dialog that Tab reaches, in order; those of a dialog opened on top of it are its own. */
function focusables(d: HTMLDialogElement, selector = FOCUSABLE) {
  return [...d.querySelectorAll<HTMLElement>(selector)].filter(
    (el) => el.closest("dialog") === d && el.getClientRects().length > 0,
  );
}

/**
 * A modal dialog: the native `<dialog>` opened with `showModal()`, so the page behind it is inert. Focus moves in
 * when it opens (to a control with the `focusOnMount` ref, else its first field, else its primary button), Tab and Shift+Tab cycle
 * inside it, and focus goes back to the control that opened it when it closes, by any route.
 */
export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });
  // The content mounts once the dialog is open: `focusOnMount` focuses an element as it mounts, and an element in a
  // closed dialog cannot take focus.
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    d.showModal();
    setOpen(true);
    const onCancel = (e: Event) => {
      e.preventDefault();
      close.current();
    };
    // The browser may close it on its own (a second Escape without a user action in between is not cancelable).
    // A caller that keeps the dialog mounted (busy, say) would leave it closed: invisible, with the page usable.
    // The caller's close is committed at once, so a dialog still on the page after it is one the caller kept open.
    // A `close` event is queued, so it can arrive once the dialog is open again (StrictMode's remount): ignore it.
    const onNativeClose = () => {
      if (d.open) return;
      flushSync(() => close.current());
      if (d.isConnected && !d.open) d.showModal();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest("dialog") !== d) return;
      // Handled here, not left to `cancel`: a page-level Escape shortcut that calls preventDefault() would stop the
      // browser from cancelling the dialog, and would act on the page behind it.
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== "Tab") return;
      const all = focusables(d);
      if (!all.length) return;
      const [first, last] = [all[0], all[all.length - 1]];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === d)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    d.addEventListener("cancel", onCancel);
    d.addEventListener("close", onNativeClose);
    d.addEventListener("keydown", onKey);
    return () => {
      d.removeEventListener("cancel", onCancel);
      d.removeEventListener("close", onNativeClose);
      d.removeEventListener("keydown", onKey);
      if (d.open) d.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (
      !open ||
      !d ||
      (d.contains(document.activeElement) && document.activeElement !== d)
    )
      return;
    (
      focusables(d, FIELD)[0] ??
      focusables(d, ".btn.primary, .btn.danger")[0] ??
      focusables(d)[0]
    )?.focus();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="overlay"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        // The press's own focus change would run after the dialog is gone and take focus off its opener.
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog card">
        <h2>{title}</h2>
        {open && children}
      </div>
    </dialog>
  );
}

export interface Choice {
  label: string;
  kind?: "primary" | "danger" | "plain";
  run: () => void;
}

export function ChoiceDialog({
  title,
  body,
  choices,
  onClose,
}: {
  title: string;
  body: ReactNode;
  choices: Choice[];
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div>{body}</div>
      <div
        className="row"
        style={{ justifyContent: "flex-end", flexWrap: "wrap" }}
      >
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        {choices.map((c) => (
          <button
            type="button"
            key={c.label}
            ref={
              c.kind === "primary" || c.kind === "danger"
                ? focusOnMount
                : undefined
            }
            className={`btn ${c.kind === "primary" ? "primary" : c.kind === "danger" ? "danger solid" : ""}`}
            onClick={() => {
              c.run();
              onClose();
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
