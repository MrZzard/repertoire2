import { about } from "./about.ts";
import { build } from "./build.ts";
import { check } from "./check.ts";
import { core } from "./core.ts";
import { endgames } from "./endgames.ts";
import type { Entry } from "./entry.ts";
import { explorer } from "./explorer.ts";
import { games } from "./games.ts";
import { home } from "./home.ts";
import { legacy } from "./legacy.ts";
import { nags } from "./nags.ts";
import { play } from "./play.ts";
import { settings } from "./settings.ts";
import { skills } from "./skills.ts";
import { train } from "./train.ts";
import { tree } from "./tree.ts";

// Every text in every language. Only the build (vite.config.ts) imports its values: the app imports its types and loads
// the texts of one language (i18n.ts). The imports name their .ts files, so Node can read them for vite.config.ts.
const MESSAGES = {
  ...core,
  ...train,
  ...home,
  ...settings,
  ...legacy,
  ...build,
  ...nags,
  ...explorer,
  ...tree,
  ...play,
  ...games,
  ...check,
  ...skills,
  ...endgames,
  ...about,
} satisfies Record<string, Entry>;
export type MessageKey = keyof typeof MESSAGES;

export type Lang = "en-GB" | "en-US" | "es" | "nl";
export type Texts = Record<MessageKey, string>;

function inLanguage(e: Entry, language: Lang): string {
  if (language === "es") return e.es;
  if (language === "nl") return e.nl;
  if (language === "en-US") return e.us ?? e.en;
  return e.en;
}

/** Every text in one language. */
export function textsIn(language: Lang): Texts {
  return Object.fromEntries(
    Object.entries<Entry>(MESSAGES).map(([key, e]) => [
      key,
      inLanguage(e, language),
    ]),
  ) as Texts;
}
