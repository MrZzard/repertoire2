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

<!-- impeccable:design-map -->
Name: Repertoire 2
Colors: primary: club-green #416a51; secondary: old-brass #a88348; tertiary: mine-green #3b7451; neutral: ivory-paper #f5f2eb; primary: club-green-soft #e2ece2; primary: moss #476949 (+65 more in the frontmatter, among them the data colours: move quality, chart series, board arrows, results bars)
Fonts: Georgia (display, headline, title, lede, numeral); Inter (body, section-label, eyebrow, caption)
Spacing: xs 6px, sm 8px, md 12px, lg 16px, xl 20px, 2xl 26px
Radius: field 8px, button 9px, card 13px, card-lg 17px, panel 20px, pill 999px
North Star: "The Club Study"
Rules:
- The One Accent Rule. Club Green is the only colour that means "you can act here." Brass and Ochre label things; they never mark a control.
- The Chess Meaning Rule. Mine Green, Slate, Brick and Ochre always mean the same thing (yours, theirs, gap, due) in every view.
- The One Token File Rule. Every theme colour is defined once per theme, in `src/styles/tokens.css`; no other stylesheet defines theme tokens, and components never hard-code a theme colour. `src/test/textContrast.test.ts` enforces it. Colours that stay the same in both themes (the Moss hero, the board arrows, the results bars) sit once in that file's plain `:root` block.
- The Twin Rule. Every colour token has a dark-mode twin, and new colours must too (the same test checks that the light and dark sets match).
- The On-Fill Rule. Each colour used as a fill has a matching text colour: `--on-accent`, `--on-mine`, `--on-gap`, `--on-due` (white in light mode, dark ink in dark mode, where the fills are pale). Text on a fill takes it, never a hard-coded white and never the fill colour itself.
- The Readable Ink Rule. Ink Muted is the lightest text colour; Ink Faint is for borders, dividers and dots, never text. `src/test/textContrast.test.ts` checks both, and board coordinates come from `coordColors` in `src/lib/device/boardTheme.ts`, shaded to 3:1 on their square.
- The Serif Speaks, the Sans Works Rule. Serif is for headings and headline numbers only.
- The Tabular Rule. Numbers that sit in columns or change in place use tabular figures (`.num`). A count in a chess-meaning colour takes a `.tone-*` class (`tone-mine`, `tone-gap`, `tone-due`, `tone-accent`, `tone-text`), not an inline colour.
- The One Lifted Hero Rule. At most one coloured, lifted block per screen.
- The Shared Shadow Rule. Cards use `var(--shadow)`, never a new shadow value, so both modes stay in step.
Elevation:
- Paper: --shadow
- Hero lift: 0 10px 24px rgba(39,63,42,.10)
- Card hover: 0 8px 28px rgba(35,49,37,.11)
- Selected tab: 0 2px 5px rgba(33,39,28,.07)
- Toast: 0 8px 30px rgba(0,0,0,.25)
Don't:
- Don't replace the Warm Studio look; PRODUCT.md commits to refining it, not redesigning it.
- Don't use pure black text or the legacy blue accent (`#2f6fd1`).
- Don't use Old Brass or Ink Faint for small text in light mode: they measure 3.1–3.4 and 3.0 against the ivory surfaces, below the 4.5:1 that small text needs.
- Don't put more small text on the light end of the Moss gradient: body text there measures 3.6 and the gold overline 2.6.
- Don't add a second accent colour or a new shadow value.
- Don't redraw the knight or swap in a chess glyph; the earlier redraw changed its shape and was reverted.
Map: docs/workspace-and-brand-2026-11-16.md
Map: public/
Map: src/styles/tokens.css (every colour, once per theme)
Map: src/styles/styles.css (base and shared components)
Map: src/styles/studio.css (shell, brand, Home, About, first run)
Map: src/styles/workspace.css (what the workspace screens share: header, board card, cards and controls)
Map: src/styles/workspace-<screen>.css (play, games, check, settings, build, train, tree), then src/styles/workspace-motion.css
Map: src/lib/device/appearance.ts
Map: src/styles/board-focus.css
Full: .impeccable/design-full.md (read a section when you need its detail)
