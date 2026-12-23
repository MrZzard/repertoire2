import {
  createElement,
  Fragment,
  type ReactNode,
  useSyncExternalStore,
} from "react";
import type { Lang, MessageKey, Texts } from "./messages/all";

// The app's language. UK English is the text the app is written in; every text has its Spanish and Dutch next to it
// (src/lib/i18n/messages/), so the compiler refuses a text without them. US English only differs where it is spelled
// differently.
//
// To translate more: add the texts to a file in src/lib/i18n/messages/ (one per part of the app) and show them with
// t('key') for plain text or rich('key') for text with <b>, <i>, <k> (a key) or parts that are themselves elements.
//
// The build writes the texts of each language to a file of its own (vite.config.ts), and a visit loads only the one it
// shows: main.tsx waits for it before the first render, setLang() before it switches.

export type { Lang, MessageKey };
export const LANGS: { id: Lang; name: string }[] = [
  { id: "en-GB", name: "English (UK)" },
  { id: "en-US", name: "English (US)" },
  { id: "es", name: "Español" },
  { id: "nl", name: "Nederlands" },
];

const FILES: Record<Lang, () => Promise<{ default: Texts }>> = {
  "en-GB": () => import("virtual:app/texts-en-GB"),
  "en-US": () => import("virtual:app/texts-en-US"),
  es: () => import("virtual:app/texts-es"),
  nl: () => import("virtual:app/texts-nl"),
};
const loaded: Partial<Record<Lang, Texts>> = {};

/** Loads the texts of a language, the current one by default. Until then t() and rich() give the key. */
export async function loadTexts(language: Lang = current): Promise<void> {
  loaded[language] ??= (await FILES[language]()).default;
}

const KEY = "repertoire2-language";

/** The language the browser asks for, when it is one of ours; otherwise UK English, the app's own. */
export function detectLang(
  languages: readonly string[] = typeof navigator !== "undefined"
    ? (navigator.languages ?? [navigator.language])
    : [],
): Lang {
  for (const l of languages) {
    const code = l.toLowerCase();
    if (code.startsWith("es")) return "es";
    if (code.startsWith("nl")) return "nl";
    if (code === "en-us") return "en-US";
    if (code.startsWith("en")) return "en-GB";
  }
  return "en-GB";
}

function read(): Lang {
  try {
    const value =
      typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (LANGS.some((l) => l.id === value)) return value as Lang;
  } catch {
    /* private browsing */
  }
  // Tests run in UK English, whatever the machine's language.
  if (import.meta.env?.MODE === "test") return "en-GB";
  return detectLang();
}

let current: Lang = read();
const listeners = new Set<() => void>();

function applyLang() {
  if (typeof document !== "undefined") document.documentElement.lang = current;
}
applyLang();

export function lang(): Lang {
  return current;
}

let picks = 0;

/** Switches the app to a language, once its texts have arrived, unless another was picked meanwhile. Rejects, keeping
 *  the current language, when they do not arrive. */
export async function setLang(value: Lang): Promise<void> {
  const pick = ++picks;
  await loadTexts(value);
  if (pick !== picks) return;
  current = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* private browsing */
  }
  applyLang();
  for (const listener of listeners) listener();
}

const raw = (key: MessageKey, language: Lang): string =>
  loaded[language]?.[key] ?? key;

const TOKEN = /<[bik]>|<\/[bik]>|\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g;

/** The text for a key in the current language, with {name} and {n|one|other} filled in. Bold and italic marks are left out. */
export function t(
  key: MessageKey,
  vars?: Record<string, string | number>,
  language: Lang = current,
): string {
  return raw(key, language).replace(
    TOKEN,
    (tok, name?: string, one?: string, other?: string) => {
      if (!name) return "";
      const v = vars?.[name];
      if (one !== undefined) return v === 1 ? one : (other ?? "");
      return v === undefined ? tok : String(v);
    },
  );
}

/** The text for a key as React content: <b> and <i> become elements, and {name} can be any content (a move in bold,
 *  a number, a link). */
export function rich(
  key: MessageKey,
  vars?: Record<string, ReactNode>,
  language: Lang = current,
): ReactNode {
  const text = raw(key, language);
  const root: ReactNode[] = [];
  // The tags opened and not closed yet, innermost last, each with the content read inside it so far.
  const open: { tag: string; children: ReactNode[] }[] = [];
  const content = () => open.at(-1)?.children ?? root;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(TOKEN)) {
    const top = content();
    if (m.index > last) top.push(text.slice(last, m.index));
    last = m.index + m[0].length;
    const [tok, name, one, other] = m;
    if (tok.length === 3 && tok[0] === "<") {
      open.push({ tag: tok[1], children: [] });
    } else if (tok[1] === "/") {
      const closed = open.pop();
      if (!closed) {
        top.push(tok); // a closing tag with nothing open is plain text
        continue;
      }
      const { tag, children } = closed;
      // <k> is a key on the keyboard.
      content().push(
        tag === "k"
          ? createElement("span", { key: n++, className: "kbd" }, ...children)
          : createElement(tag, { key: n++ }, ...children),
      );
    } else if (one !== undefined) {
      top.push(vars?.[name] === 1 ? one : (other ?? ""));
    } else {
      const v = vars?.[name];
      top.push(
        v === undefined
          ? tok
          : typeof v === "object" && v !== null
            ? createElement(Fragment, { key: n++ }, v)
            : String(v),
      );
    }
  }
  if (last < text.length) content().push(text.slice(last));
  return createElement(Fragment, null, ...root);
}

/** Re-renders the component when the language changes; returns the current one. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    lang,
    () => "en-GB" as Lang,
  );
}

/** A table of names by id that reads `prefix.id` in the current language whenever it is used. */
export function localized<K extends string>(
  prefix: string,
): Readonly<Record<K, string>> {
  return new Proxy({} as Record<K, string>, {
    get: (_, id) => t(`${prefix}.${String(id)}` as MessageKey),
  });
}

/** The feedback issue link with its title and opening lines replaced: for asking for another language. */
export function withSubjectAndBody(
  href: string,
  subject: string,
  body: string,
): string {
  return href
    .replace(/title=[^&]*/, `title=${encodeURIComponent(subject)}`)
    .replace(/body=/, `body=${encodeURIComponent(body)}`);
}
