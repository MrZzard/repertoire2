# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Installable as a PWA (Chrome, Edge, Android, iOS Add to Home Screen) that works offline; the design language stays the web one.

## Users

Primary: the fork's owner (MrZzard), an adult club player who builds, checks and trains their own opening repertoires and analyses their own games. Their workflows win when a design choice has to pick one.

Secondary: anyone who opens the public site (https://mrzzard.github.io/repertoire2/). They arrive with no account and no guide, so screens must make sense to a first-time visitor without slowing the owner down.

Several players can share one device, each with their own rating, colours, repertoires and training.

## Product Purpose

Repertoire 2 lets a chess player build opening repertoires with no size limit, see every branch at once, find the gaps that matter, and remember their moves through spaced repetition (FSRS). The games they actually play feed back into training: mistakes they choose become cards in the same deck. Beyond openings it trains tactics, calculation and endgames.

Success: the player meets fewer unprepared positions in their games and repeats fewer of the same mistakes.

## Positioning

What Chessbook and Chessable can't truthfully claim, and what future work must protect:

- **Free, with no limits.** No move limit, no account, no paywall, no sign-up. Never add a gate. Voluntary tips may come later; a tip never unlocks anything.
- **Your data stays yours.** Everything lives in the browser on the device. Sync and backup go only through the user's own Google Drive (`drive.file` scope: the app sees only its own files). There is no server, and there must never be one that holds user data.
- **One loop from your own games.** Games imported from Lichess or PGN are analysed on the device, and the mistakes the player picks join their repertoire training in one daily session.

## Operating Context

- **Desktop first.** Building, the Tree, Check and game analysis happen mostly on a desktop computer; the desktop layout sets the bar. Phones are used for reviews and must keep every function: finger-sized controls (about 40 px), no hover- or key-only paths, the Tree top-down by default.
- A daily rhythm: open the Overview, see "Today", train, close. Building happens in longer sessions.
- Repertoires come in from Chessbook, Chessable or Lichess studies as PGN; courses the user owns are imported as PGN and kept on the device only.
- Outside data: the Lichess opening database (games and Masters) at the player's rating, Lichess puzzles, a local engine, and the Maia-3 human-like opponent (600–2600).
- Google gives browser apps one-hour sessions, so a returning user often sees *Not synced since …* and must tap **Sync now**. Long-open tabs can run an old version until reloaded.

## Capabilities and Constraints

- Screens: Overview, Build, Tree, Train, Play, Skills (Tactics, Calculation, Endgames, Your material), Games, Check, Settings, About.
- The repertoire is a graph of positions, so transpositions share their continuation.
- Offline: building, training and playing Maia work without a network; the Lichess database, game imports and sync need one.
- Languages: Español, Nederlands, English (US), English (UK). Every UI string is translated (`src/lib/i18n/messages/`); chess opening names and release notes stay as they are. New text needs all four.
- Stack in place: React + TypeScript + Vite, Playwright end-to-end tests, deployed to GitHub Pages.
- License: GPLv3, inherited from the original project by `zeddyfree-art`; this fork's changes stay in the fork.
- Merging across devices keeps data a version doesn't know about; nothing may silently drop user data.

## Brand Commitments

- **Keep and improve the current look.** The Warm Studio style (see `docs/workspace-and-brand-2026-11-16.md`), with its laurel-knight mark (navigation, favicon, PWA icons) and its palette and fonts, is the look to preserve. Design work refines it (accessibility, contrast, sizes, consistency) and does not replace it. A redesign is on hold since 2026-12-14; change this line if it restarts.
- Board themes from Lichess (AGPL-3.0) and Rookahead (GPL-3.0) carry their licences (`public/boards/README.md`).

## Evidence on Hand

- README screenshots in `docs/screenshots/` use a demo repertoire and sample percentages, not live Lichess numbers.
- Changelog: `src/lib/device/changelog.ts`; privacy and terms pages in `public/`.
- No testimonials, user counts, reviews or press exist. Do not invent any.

## Product Principles

1. **Never gate, never collect data.** No account, paywall, limit or server-held data, whatever a feature seems to need. Optional tips are allowed; they unlock nothing.
2. **The owner's training comes first, a newcomer is never lost.** Density and speed for the daily user; enough labels and empty-state guidance that a first visit still works.
3. **Prepare for real opponents.** Frequencies, gaps and practice reflect what people at the player's rating actually play.
4. **One deck, one daily session.** New features feed the shared training loop rather than starting a separate one.
5. **Desktop sets the bar, phone keeps every function.** Nothing is desktop-only; nothing is cut to fit a phone.
