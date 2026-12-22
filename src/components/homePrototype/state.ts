// PROTOTYPE, throwaway. Which Home to show and in which situation, kept in the address (?variant=A&state=due).
// The app shell reads `due` and `noRep` from here, so the menu matches the sample data. Nothing is saved.
import { create } from "zustand";

export const VARIANTS = {
  A: "With the session card",
  D: "Overview sections instead",
  B: "Side by side",
  C: "Board first",
  now: "Today's Home (your own data)",
} as const;
export type Variant = keyof typeof VARIANTS;

export const STATES = {
  due: "Reviews due",
  fresh: "Reviews done, new moves left",
  done: "All done",
  paused: "All paused",
  first: "New player",
} as const;
export type Situation = keyof typeof STATES;

const params = new URLSearchParams(
  typeof location === "undefined" ? "" : location.search,
);
const pick = <T extends object>(
  of: T,
  name: string,
  otherwise: keyof T,
): keyof T => {
  const value = params.get(name);
  return value && value in of ? (value as keyof T) : otherwise;
};

interface Proto {
  on: boolean;
  variant: Variant;
  state: Situation;
  due: number;
}

export const useHomeProto = create<Proto>(() => ({
  on: import.meta.env.DEV && params.has("variant"),
  variant: pick(VARIANTS, "variant", "A"),
  state: pick(STATES, "state", "due"),
  due: 0,
}));

export function show(patch: Partial<Pick<Proto, "variant" | "state">>) {
  useHomeProto.setState(patch);
  const { variant, state } = useHomeProto.getState();
  const url = new URL(location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("state", state);
  history.replaceState(null, "", url);
  scrollTo(0, 0);
}

/** What the menu shows while a prototype Home is open; null means the app's own values. */
export function useProtoShell() {
  const { on, variant, state, due } = useHomeProto();
  return on && variant !== "now" ? { due, noRep: state === "first" } : null;
}
