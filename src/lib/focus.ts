/**
 * A callback ref that focuses its element once, when it mounts: the control a dialog or a drill step opens on.
 * React calls a ref that keeps the same identity only on mount and unmount, so later renders leave focus alone.
 * Inside a `Dialog` the element mounts once the dialog is open, and the dialog's own first-field focus then skips.
 */
export function focusOnMount(el: HTMLElement | null) {
  el?.focus();
}
