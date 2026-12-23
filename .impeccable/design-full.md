---
name: Repertoire 2
description: Warm Studio — a calm, warm, practical chess training workspace.
colors:
  club-green: "#416a51"
  club-green-soft: "#e2ece2"
  moss: "#476949"
  moss-light: "#6e8663"
  moss-deep: "#2b4931"
  moss-deep-hover: "#1c3823"
  old-brass: "#a88348"
  ivory-paper: "#f5f2eb"
  ivory-surface: "#fffdf8"
  ivory-surface-2: "#f0ece3"
  ivory-surface-3: "#e7e1d6"
  paper-border: "#ded7ca"
  ink-green: "#242b27"
  ink-muted: "#5c6660"
  ink-faint: "#8e968e"
  mine-green: "#3b7451"
  mine-green-soft: "#e0eee4"
  slate: "#606979"
  slate-soft: "#e8eaf0"
  brick: "#ac4b38"
  brick-soft: "#f8e7e0"
  ochre: "#8a6329"
  ochre-soft: "#f7edd8"
  tree-edge: "#c9c1b2"
  club-green-dark: "#a3c9a2"
  club-green-soft-dark: "#30463a"
  old-brass-dark: "#dec08c"
  ivory-paper-dark: "#161e1d"
  ivory-surface-dark: "#202a28"
  ivory-surface-2-dark: "#2a3531"
  ivory-surface-3-dark: "#35423b"
  paper-border-dark: "#3b4942"
  ink-green-dark: "#f0f1e9"
  ink-muted-dark: "#b5c0b6"
  ink-faint-dark: "#89988e"
  mine-green-dark: "#8ac99b"
  slate-dark: "#b2c0cb"
  brick-dark: "#e68e76"
  ochre-dark: "#e5ba75"
  mine-green-soft-dark: "#284334"
  slate-soft-dark: "#313e46"
  brick-soft-dark: "#4c302b"
  ochre-soft-dark: "#4a3e2a"
  tree-edge-dark: "#536157"
  on-club-green: "#ffffff"
  on-club-green-dark: "#161e1d"
  on-ochre: "#ffffff"
  on-ochre-dark: "#161e1d"
  on-mine-green: "#ffffff"
  on-mine-green-dark: "#161e1d"
  on-brick: "#ffffff"
  on-brick-dark: "#161e1d"
  blunder-red: "#d03b3b"
  blunder-red-dark: "#f0726a"
  mistake-amber: "#c06a00"
  mistake-amber-dark: "#f0a640"
  inaccuracy-blue: "#4f7fb8"
  inaccuracy-blue-dark: "#82aee6"
  engine-violet: "#7a3db8"
  engine-violet-dark: "#b88ae6"
  series-blue: "#2a78d6"
  series-blue-dark: "#3987e5"
  series-orange: "#eb6834"
  series-orange-dark: "#d95926"
  series-green: "#1baf7a"
  series-green-dark: "#199e70"
  arrow-engine-violet: "#7a3db8"
  arrow-gap-orange: "#d0502b"
  bar-white-wins: "#f4f4f4"
  bar-draw: "#a8a8a8"
  bar-black-wins: "#3a3a3a"
typography:
  display:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(34px, 4.2vw, 58px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.046em"
  headline:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(26px, 2.95vw, 41px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  lede:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(16px, 1.9vw, 24px)"
    fontWeight: 400
    lineHeight: 1.35
  numeral:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(24px, 2.2vw, 34px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.008em"
  section-label:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "0.04em"
  eyebrow:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "11px"
    fontWeight: 800
    letterSpacing: "0.14em"
  caption:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  field: "8px"
  button: "9px"
  card: "13px"
  card-lg: "17px"
  panel: "20px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "26px"
components:
  button-default:
    backgroundColor: "{colors.ivory-surface}"
    textColor: "{colors.ink-green}"
    rounded: "{rounded.button}"
    padding: "0 12px"
    height: "34px"
  button-default-hover:
    backgroundColor: "{colors.ivory-surface-2}"
  button-primary:
    backgroundColor: "{colors.club-green}"
    textColor: "{colors.on-club-green}"
    rounded: "{rounded.button}"
    padding: "0 12px"
    height: "34px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-green}"
    rounded: "{rounded.button}"
    height: "34px"
  button-ghost-hover:
    backgroundColor: "{colors.ivory-surface-2}"
  button-small:
    rounded: "{rounded.button}"
    padding: "0 8px"
    height: "28px"
  button-large:
    rounded: "{rounded.button}"
    padding: "0 18px"
    height: "44px"
  button-session:
    backgroundColor: "{colors.moss-deep}"
    textColor: "{colors.ivory-surface}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "48px"
  input:
    backgroundColor: "{colors.ivory-surface}"
    textColor: "{colors.ink-green}"
    rounded: "{rounded.field}"
    padding: "0 10px"
    height: "34px"
  chip:
    backgroundColor: "{colors.ivory-surface}"
    textColor: "{colors.ink-green}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "26px"
  chip-on:
    backgroundColor: "{colors.club-green-soft}"
    textColor: "{colors.club-green}"
  badge-mine:
    backgroundColor: "{colors.mine-green-soft}"
    textColor: "{colors.mine-green}"
    rounded: "{rounded.pill}"
    padding: "1px 7px"
  badge-opp:
    backgroundColor: "{colors.slate-soft}"
    textColor: "{colors.slate}"
    rounded: "{rounded.pill}"
    padding: "1px 7px"
  badge-gap:
    backgroundColor: "{colors.brick-soft}"
    textColor: "{colors.brick}"
    rounded: "{rounded.pill}"
    padding: "1px 7px"
  badge-due:
    backgroundColor: "{colors.ochre-soft}"
    textColor: "{colors.ochre}"
    rounded: "{rounded.pill}"
    padding: "1px 7px"
  card:
    backgroundColor: "{colors.ivory-surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  workspace-card:
    backgroundColor: "{colors.ivory-surface}"
    rounded: "{rounded.card-lg}"
    padding: "22px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-green}"
    rounded: "12px"
    padding: "0 15px"
    height: "51px"
  nav-item-on:
    backgroundColor: "{colors.club-green-soft}"
    textColor: "{colors.club-green}"
  tabs:
    backgroundColor: "{colors.ivory-surface-2}"
    rounded: "11px"
    padding: "4px"
  tab-on:
    backgroundColor: "{colors.ivory-surface}"
    textColor: "{colors.ink-green}"
    rounded: "8px"
    height: "30px"
---

# Design System: Repertoire 2

## Overview

**Creative North Star: "The Club Study"**

Repertoire 2 feels like a quiet room in a chess club: ivory paper, green baize, a brass lamp, and a board on the table. The player comes here every day to train, so the room is warm but never busy. Serif headlines give the room its voice. A plain sans-serif carries the working interface, where the player reads moves, numbers and controls at speed.

The mood is warm, calm and practical. Warmth comes from the paper tones, the club green and a touch of brass, not from decoration. Each screen has one clear thing to do next. On Home that is the green "Today" session hero. In Build, Train and Tree it is the board, framed as the main instrument with calm cards around it. Density is high where the owner works daily (Build's side panel, the explorer table, the tree), and the editorial serif appears only in headings and big numbers.

The look is called Warm Studio in the repo (`docs/workspace-and-brand-2026-11-16.md`), and PRODUCT.md commits to keeping and improving it. Refine it; do not replace it. The identity assets are fixed: the laurel-knight mark and wordmark (`public/`), and the photographic ivory queen in the Home header.

**Key Characteristics:**
- Ivory paper page, slightly brighter ivory cards, hairline warm borders.
- Club green as the single interactive accent; brass and ochre for small labels and highlights.
- Georgia serif for headings, numerals and the italic lede; system sans for everything else.
- Generous rounding (9px controls, 13–20px cards, pill-shaped main actions).
- Soft, wide paper shadows on cards; one lifted, coloured hero per screen.
- Light and dark modes are both first-class; every colour has a dark twin.
- Desktop gets a fixed left sidebar; phones get a bottom tab bar; no feature is cut on phones.

## Colors

A warm, low-saturation palette: green on paper, with brass and earth tones that carry chess meaning (your moves, the opponent's, gaps, due cards).

Every token is set once per theme in `src/styles/tokens.css` (`:root[data-theme="light"]`, which also applies on the bare `:root`, and `:root[data-theme="dark"]`), the `--studio-gold` label included. Colours that stay the same in both themes (the Moss hero, the board arrows, the results bars) sit once in that file's plain `:root` block. The theme is always set as a `data-theme` attribute by `src/lib/device/appearance.ts`. `src/test/textContrast.test.ts` checks that no other stylesheet defines theme tokens and that both sets have the same names. Code reads the CSS variables (`--accent`, `--surface`, `--gap`…); the names below are the design names for them.

### Primary
- **Club Green** (`--accent`): the one interactive accent. Primary buttons, the active nav item, selected chips, focus rings, progress bars and chart lines. In dark mode it turns into a pale sage so it stays bright on the dark green page.
- **On Club Green** (`--on-accent`): text and marks on a Club Green fill. White in light mode (6.2:1); Ivory Paper's dark ink in dark mode (9.2:1), because there the accent is pale. Used by the primary button, the current move in a line, the theme toggle, the active Skills tab and its badge, the current calculation depth and the drawing-count pip.
- **On Mine Green** (`--on-mine`) and **On Brick** (`--on-gap`): text on a Mine Green or Brick fill (the "saved as a card" button in game review, the Delete button of confirm dialogs). White in light mode (5.5:1); dark ink in dark mode (8.8:1 and 6.9:1).
- **Club Green Soft** (`--accent-soft`): the tint behind selected nav items, selected chips, info feedback and hover on move rows.
- **Moss** and **Moss Light** (`--moss`, `--moss-light`): the two ends of the gradient on the Home "Today" session hero (`linear-gradient(119deg, var(--moss), var(--moss-light))`). The same in both themes; used nowhere else.
- **Moss Deep** (`--moss-deep`, hover `--moss-deep-hover`): the solid pill button that sits on the Moss hero.

### Secondary
- **Old Brass** (`--studio-gold`): eyebrow labels on workspace headers and the icons in the KPI tiles. Ornamental, small, never interactive.
- **Ochre** (`--due`): cards due for review, and the eyebrow on Home and the repertoire cards.

### Tertiary (chess meaning)
- **Mine Green** (`--mine`): your repertoire's moves and your side.
- **Slate** (`--opp`): the opponent's moves.
- **Brick** (`--gap`): gaps in the repertoire, blunders and misses, destructive actions.
- Each has a **Soft** tint for badge backgrounds; the text of a badge is always its own full colour on its soft tint.

### Data colours
Colours for data, not for actions or chess meaning. Each is a token in `src/styles/tokens.css`; keep them out of controls and decoration.
- **Move quality** (`--blunder`, `--mistake`, `--inaccuracy`): the `??`, `?` and `?!` symbols on moves, with lighter twins in dark mode.
- **Engine Violet** (`--engine`): the engine's moves in the move key; **Arrow Engine Violet** (`--arrow-engine`) is the same colour for the engine arrow's key, kept fixed because the board brushes in `src/ui/Board.tsx` don't change with the theme.
- **Arrow Gap Orange** (`--arrow-gap`): the key for the gap arrow on the board, fixed for the same reason.
- **Chart series** (`--series-1`, `--series-2`, `--series-3`): blue, orange and green lines in Insights, each with a dark twin.
- **Results bars** (`--white-bar`, `--draw-bar`, `--black-bar`): White's and Black's sides in the win/draw/loss bars, the eval bar beside the board and the eval graph. The same in both themes so they read as the pieces' colours.

### Neutral
- **Ivory Paper** (`--bg`): the page.
- **Ivory Surface** (`--surface`): cards, sidebar, bottom bar, default buttons, fields.
- **Ivory Surface 2 / 3** (`--surface-2`, `--surface-3`): tab tracks, hover fills, progress tracks, inset option tiles.
- **Paper Border** (`--border`): every hairline: card edges, dividers, chips, fields.
- **Ink Green** (`--text`): body text; a green-tinted near-black, never pure black.
- **Ink Muted** (`--muted`): secondary text and captions.
- **Ink Faint** (`--faint`): borders, dividers and dots only, never text (2.99:1 on Ivory Surface).
- **Tree Edge** (`--edge`): lines between nodes in the repertoire tree.
- **Scrollbar Thumb** (#b9b3a6, light mode only): the page scrollbar's thumb on an Ivory Paper track, set as `scrollbar-color` in `src/styles/tokens.css`. It is browser chrome, not a token, so it has no dark twin: dark mode uses the browser's own scrollbar (`scrollbar-color: auto`).

### Named Rules
**The One Accent Rule.** Club Green is the only colour that means "you can act here." Brass and Ochre label things; they never mark a control.

**The Chess Meaning Rule.** Mine Green, Slate, Brick and Ochre always mean the same thing (yours, theirs, gap, due) in every view. Never use them for decoration or for another meaning.

**The Twin Rule.** Every colour token has a dark-mode twin, and new colours must too. Read the CSS variable; never hard-code a light-mode hex in a component.

**The One Token File Rule.** Every theme colour is defined once per theme, in `src/styles/tokens.css`; no other stylesheet defines theme tokens, and components never hard-code a theme colour. `src/test/textContrast.test.ts` enforces it. Colours that stay the same in both themes (the Moss hero, the board arrows, the results bars) sit once in that file's plain `:root` block.

**The Readable Ink Rule.** Ink Muted is the lightest text colour; Ink Faint is for borders, dividers and dots, never text. `src/test/textContrast.test.ts` checks both, and board coordinates come from `coordColors` in `src/lib/device/boardTheme.ts`, shaded to 3:1 on their square.

**The On-Fill Rule.** Anything drawn on a fill takes that fill's `--on-*` colour (`--on-accent`, `--on-mine`, `--on-gap`, `--on-due`), never a hard-coded white and never the fill itself. Accent text on an accent fill measured 1:1 and vanished; white on the pale dark-mode Mine Green measured 1.9:1.

## Typography

**Display Font:** Georgia (with 'Times New Roman', serif)
**Body Font:** Inter (with ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif)

Inter is named first but no web font ships, so most visitors see their system UI font (Segoe UI on Windows, San Francisco on Apple devices). Treat the body face as "the platform sans."

**Character:** a bookish serif for the voice of the room (greetings, section titles, the numbers that matter) beside a neutral sans that keeps dense working screens fast to scan.

### Hierarchy
- **Display** (Georgia 700, clamp 34–58px, line-height 1.06, tight tracking): the Home greeting only.
- **Headline** (Georgia 700, clamp 26–41px): the Today hero title and workspace header titles (Build, Train, Tree use clamp 26–37px).
- **Title** (Georgia 700, 25px, 22px on phones): panel and section headings such as "Continue where you left off."
- **Lede** (Georgia italic, clamp 16–24px, muted): the one line under the greeting.
- **Numeral** (Georgia 700, clamp 24–34px): KPI tiles, repertoire card stats, the training count.
- **Body** (sans 400, 14px, line-height 1.45): all working text, controls, tables.
- **Section label** (sans 650, 13px, caps, 0.04em, muted): `h3` labels inside working panels.
- **Eyebrow** (sans 750–800, 10–12px, caps, 0.12–0.14em): small kicker above a headline, in Ochre or Old Brass.
- **Caption** (sans, 11–12px, muted): stat labels, chart notes, list sub-lines.

### Named Rules
**The Serif Speaks, the Sans Works Rule.** Serif is for headings and headline numbers only. Moves, tables, buttons, form labels and anything read at speed stay in the sans.

**The Tabular Rule.** Numbers that sit in columns or change in place use tabular figures (`.num`). A count in a chess-meaning colour takes a `.tone-*` class (`tone-mine`, `tone-gap`, `tone-due`, `tone-accent`, `tone-text`), not an inline colour.

## Layout

- **Desktop (1101px and up):** a fixed left sidebar 248px wide holds the brand (90px tall) and the nav; main content is padded 17–27px and capped at 1660px. Home caps at 1400px.
- **Mid widths (601–1100px):** the nav moves into the top bar; the brand shrinks to the knight with the word "repertoire," and the full lockup is hidden.
- **Phones (600px and down):** the nav becomes a fixed bottom tab bar of equal-width buttons with tiny labels, padded for the safe area; main content gets 85–88px of bottom padding to clear it.
- **Workspaces:** Build and Train are a two-column grid of board plus side panel above 900px, one column below. The board size comes from `--board`, a `min()`/`clamp()` of viewport height, width and the `--board-hmax` cap set by `Board.tsx`, so the whole board always fits. Build's board column is sized to the whole board card, not the board alone (`--board-card`: the board plus 44px for the eval bar, its gap, the card padding and border), so the board never spills out of its card. In one column the board sticks under the top bar while the panel scrolls beneath it (`src/styles/board-focus.css`).
- **Home:** a two-column dashboard flow (hero across the top, Continue and Progress side by side, KPI row) that becomes one column at 850px.
- **Rhythm:** gaps step through 6, 8, 12, 16, 20 and 26px; cards pad 16–26px, tighter on phones (15–20px).
- **Breakpoints in use:** 1100, 920/900, 850, 700, 600, 480 and 360px.

## Elevation & Depth

Warm Studio is soft paper. Cards sit slightly above the page with one shared, wide, faint shadow and a hairline border. Only the Today session hero is lifted and coloured, which is what makes it the first thing to do.

### Shadow Vocabulary
- **Paper** (`--shadow`; light `0 2px 4px rgba(36,43,39,.035), 0 12px 32px rgba(36,43,39,.055)`, dark `0 2px 8px rgba(0,0,0,.12), 0 14px 35px rgba(0,0,0,.18)`): every card, workspace header, board frame and KPI tile.
- **Hero lift** (`0 10px 24px rgba(39,63,42,.10)`): the Today session hero only.
- **Card hover** (`0 8px 28px rgba(35,49,37,.11)` with a 2px rise): repertoire cards on Home.
- **Selected tab** (`0 2px 5px rgba(33,39,28,.07)`): the active tab inside a tab track.
- **Toast** (`0 8px 30px rgba(0,0,0,.25)`): the inverted toast at the bottom of the screen.

### Named Rules
**The One Lifted Hero Rule.** At most one coloured, lifted block per screen. Everything else is paper.

**The Shared Shadow Rule.** Cards use `var(--shadow)`, never a new shadow value, so both modes stay in step.

## Shapes

Soft, generous curves throughout; nothing square except the chessboard squares.
- **Fields and small controls:** gently rounded (8px).
- **Buttons:** 9px.
- **Cards:** 13px (`--radius`) for working cards, 17px for workspace and repertoire cards, 19–20px for the hero, workspace header and Home panels.
- **Pills (999px):** main actions (session buttons, train actions), chips, badges, the repertoire selector, the theme toggle and the back-to-Home link.
- **Circles:** icon buttons in the preview and Continue list (39–46px).
- **Board:** 5–8px corners inside a 16px-rounded board frame.
- **Tree nodes:** 9px-rounded rectangles; the selected node gets a heavier stroke.

## Components

### Buttons
Soft, sure and quiet: one clear main action per area, the rest calm.
- **Default** (`.btn`): Ivory Surface, hairline border, 34px tall, 9px corners; hover fills with Ivory Surface 2. Sizes: small 28px, large 44px.
- **Primary** (`.btn.primary`): Club Green fill with On Club Green text (white in light mode, dark ink in dark mode); hover brightens slightly. In Train, primary buttons become pills.
- **Ghost** (`.btn.ghost`): no border or fill until hover.
- **Danger** (`.btn.danger`): Brick text; `.solid` fills with Brick.
- **Session pill** (`.studio-training-button`): Moss Deep pill on the hero, 48px tall, rising 1px on hover. Secondary hero buttons are translucent dark pills with a white outline.
- **Disabled:** 45% opacity.

### Chips and badges
- **Chips** (`.chip`): 26px pills with a hairline border; selected chips take Club Green Soft with Club Green text and border.
- **Badges** (`.badge`): small pills (11.5px, weight 600) in the chess-meaning colours, each colour's full tone on its own soft tint.
- **Workspace chip** (`.studio-workspace-chip`): Ivory Surface 2 pill in the workspace header naming the current repertoire.

### Cards / Containers
- **Corner Style:** 13px working cards, 17px workspace cards, 20px panels.
- **Background:** Ivory Surface on Ivory Paper; inset tiles inside cards use Ivory Surface 2.
- **Shadow Strategy:** Paper shadow (see Elevation).
- **Border:** 1px Paper Border always.
- **Internal Padding:** 16px default, 22–26px on Home panels.

### Inputs / Fields
- **Style:** 34px, 1px Paper Border, 8px corners, Ivory Surface.
- **Focus:** Club Green border plus a 3px Club Green Soft halo; keyboard focus on any control shows a 3px Club Green outline 3px out.
- **Selects:** native options are recoloured per theme so they stay readable.

### Navigation
- **Desktop sidebar:** 51px rows, 12px corners, 20px icons with labels; the active row takes Club Green Soft and Club Green text in bold. Settings is pinned to the bottom.
- **Phone bottom bar:** icon over a 9px label, equal widths, Ivory Surface with a top hairline and a faint upward shadow.
- **Brand:** the full laurel-knight lockup in light mode on desktop; the knight plus the word "repertoire" in dark mode and on smaller screens; the knight alone on phones.

### Tabs
- A segmented track of Ivory Surface 2 (4px padding, 9–11px corners); the active tab is an Ivory Surface lozenge with a small shadow; inactive tabs use muted text.

### Today session hero (signature)
The Moss gradient block on Home: an eyebrow, a serif headline, one line of status, then a row of pill actions. A faint leaf motif sits in the bottom-right. It is the only coloured block on Home.

### Workspace header (signature)
Each workspace (Build, Train, Tree, Play, Games, Check) opens with the same 20px-rounded card: an Old Brass eyebrow, a serif headline, a muted line, and on the right the repertoire chip and a back-to-Home pill. A faint brass radial glow warms the top-right corner.

### Board frame
The chessboard sits in a 10px-padded, 16px-rounded Ivory Surface frame with the Paper shadow; board controls sit in their own rounded toolbar card beneath.

## Do's and Don'ts

### Do:
- **Do** read colours from the CSS variables (`--accent`, `--surface`, `--gap`…) so light and dark modes both work.
- **Do** keep Club Green for actions and selection only, and keep the chess-meaning colours to their meanings.
- **Do** colour text and marks on a fill with its `--on-*` colour (`--on-accent`, `--on-mine`, `--on-gap`, `--on-due`).
- **Do** add a new colour to `src/styles/tokens.css`, with its dark twin, rather than in a component or a feature stylesheet.
- **Do** set headings and headline numbers in Georgia and everything else in the platform sans.
- **Do** use `var(--shadow)` and a 1px Paper Border on every new card.
- **Do** keep one lifted, coloured hero per screen at most.
- **Do** design desktop first and keep every function on phones; move the nav to the bottom bar under 600px.
- **Do** keep the laurel-knight mark and wordmark exactly as supplied in `public/`.
- **Do** honour `prefers-reduced-motion` for the small rises on hover.

### Don't:
- **Don't** replace the Warm Studio look; PRODUCT.md commits to refining it, not redesigning it.
- **Don't** use pure black text or the legacy blue accent (`#2f6fd1`).
- **Don't** use Old Brass or Ink Faint for small text in light mode: they measure 3.4 and 3.0 against Ivory Surface, below the 4.5:1 that small text needs. Use them for icons, large text or decoration, or darken them. (They pass in dark mode.)
- **Don't** put more small text on the light end of the Moss gradient: body text there measures 3.6 and the gold overline 2.6. Fixing both is open work.
- **Don't** add a second accent colour or a new shadow value.
- **Don't** redraw the knight or swap in a chess glyph; the earlier redraw changed its shape and was reverted.
