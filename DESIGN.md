---
name: DOCK/OPS
description: Warehouse console for a small used-book seller, signed like an international airport terminal.
colors:
  sign: "#ffcc00"
  ink: "#0b0b0b"
  ground: "#ffffff"
  frame: "#1a1a1a"
  well: "#e6e6e6"
  muted: "#9a9a9a"
  alert: "#c4271a"
typography:
  display:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.25
  figure:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "6rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
  title:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
  body:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    letterSpacing: "0.05em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    fontFeature: "tnum"
  key:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "20px"
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  sign-band:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "32px 40px"
  sign-band-inset:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.none}"
    size: "112px"
  top-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    height: "52px"
    padding: "0 24px"
  tab-current:
    textColor: "{colors.ground}"
    typography: "{typography.body}"
    padding: "4px 16px 0"
  tab-pending:
    textColor: "{colors.muted}"
    typography: "{typography.body}"
    padding: "4px 16px 0"
  status-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.muted}"
    height: "32px"
    padding: "0 24px"
  status-offline-flag:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.ground}"
    typography: "{typography.code}"
    padding: "0 6px"
  key-hint:
    textColor: "currentColor"
    typography: "{typography.key}"
    rounded: "{rounded.none}"
    padding: "0 6px"
  table-header:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    padding: "8px 16px 8px 0"
---

# Design System: DOCK/OPS

## Overview

**Creative North Star: "The Terminal Junction"**

Every screen is a junction in an airport terminal. One yellow sign band across the full width names where to go next; the work sits beneath it on white, and black chrome frames the top and bottom like the housings of overhead signage. The operator reads the sign, acts by key or touch, and the sign re-signs itself (the Board refreshes from the server every 10 seconds and the band swaps content outright).

The system is flat, square and high-contrast. Hierarchy comes from scale and from the yellow/black/white triad, never from shadow, tint or rounding. Type is one humanist sans (Hind) in sentence case on a short, steep ladder: monumental figures and a 44px message on the sign, ordinary sizes for the work. Anything an operator might type, scan or compare (service checks, commands, versions, and later ISBNs, shelf codes, order IDs) is set in JetBrains Mono. Confirmed rejections from the direction: the grey admin dashboard (sidebar, KPI tiles, pill soup) and the retro-terminal costume.

State changes are hard cuts. Nothing in the shipped shell transitions, fades or eases.

**Key Characteristics:**

- One sign-yellow band per screen, naming the single next action.
- Sign-black chrome: 52px top bar with tabs and key hints, 32px pinned status bar with key hints and live service health.
- White work ground; hairline rules, no boxes or cards.
- Authored stroke pictograms, white on a black square inset.
- Codes in tabular mono; numbers monumental.
- Square everything; no shadows; no motion.

## Colors

A three-colour sign triad (yellow, black, white) plus one exception red; greys only serve chrome and rules.

### Primary

- **Sign Yellow** (`sign`): reserved for "your next action". Shipped uses: the sign band background, the 4px underline marking the current tab, and the focus ring on black chrome. Also the text-selection highlight. Held/act-now flags on later screens may use it; nothing else may.

### Neutral

- **Sign Black** (`ink`): all type on white and on yellow, the top bar, the status bar, the pictogram inset, the 2px rule under table headers, and the focus ring on light surfaces.
- **Work White** (`ground`): the page ground beneath the sign, and text on black chrome and on the alert flag.
- **Panel Frame** (`frame`): declared in tokens; in the shipped shell it appears only as the scrollbar thumb. No panel uses it yet; do not treat a usage pattern as established.
- **Quiet Well** (`well`): the 1px hairline between table rows and the scrollbar track. The contract names it for quiet wells (filled regions); no well exists in the build yet.
- **Dim Sign** (`muted`): secondary text on black only: pending tabs and status-bar text. On white it fails contrast (about 2.8:1); never use it there.

### Tertiary

- **Exception Red** (`alert`): an exception or outage. On black chrome it is a filled flag with white bold text; on white it is bold red text (Offline in the services table). It never sits on yellow; when an outage is the next action, the sign band carries it in yellow/black with the alert pictogram.

### Named Rules

**The One Sign Rule.** Each screen shows at most one sign band, and yellow appears nowhere else except the current-tab marker, the focus ring on black, and act-now flags. If two things are yellow, one of them is wrong.

**The Red Is Not Yellow Rule.** Red marks what is broken; yellow marks what to do next. An outage that needs action gets the yellow band for the action and red only on the status itself.

## Typography

**Display Font:** Hind (with ui-sans-serif, system-ui), weights 400/600/700, served by next/font
**Body Font:** Hind
**Label/Mono Font:** JetBrains Mono (with ui-monospace)

**Character:** A plain humanist sign face that stays legible at 96px and at 14px, paired with a mono that makes every code read as data.

### Hierarchy

- **Figure** (700, 6rem desktop / 3.75rem phone, line-height 1, tabular numerals): the monumental number at the right of the sign band (count, step, later shelf code), with a 1.125rem/1rem semibold label beneath.
- **Display** (700, 2.75rem desktop / 1.875rem phone, tight leading, balanced wrap): the sign band message; the page's only h1.
- **Headline** (700, 1.5rem): section headings in the work area ("Services").
- **Title** (600, 1.25rem desktop / 1.125rem phone): the sign band detail line.
- **Body** (400, 1rem): table cells and running text; first-column cell text at 600.
- **Label** (600, 0.875rem, 0.05em tracking, uppercase): table column headers only.
- **Code** (JetBrains Mono 400, 0.875rem): health checks, commands, service names and version in the status bar. Inline code inside larger text is set at 0.9em in the surrounding weight (semibold in the sign's detail line) with word-spacing -0.3em, so a command like `make up` reads as one unit instead of opening a full-cell gap.
- **Key** (JetBrains Mono 400, 0.75rem, 20px line): key-hint caps.

### Named Rules

**The Code Is Mono Rule.** Every identifier, command, check, version or scan value is set in JetBrains Mono, including inline inside a Hind sentence. Prose and labels never are.

**The Sentence Case Rule.** Messages, headings, tabs and labels are sentence case. The single exception in the build is table column headers (uppercase, tracked), which act as column signage.

## Layout

Vertical stack: 52px black top bar, full-width sign band, white work area, 32px black status bar made sticky at the bottom of the viewport. There is no sidebar.

- **Chrome inset:** 16px phone, 24px desktop. Tabs: 12px phone / 16px desktop horizontal padding, 4px top padding to sit optically above the 4px underline.
- **Sign band:** 24px padding and 24px column gap on phone; 40px horizontal, 32px vertical padding and 40px column gap on desktop. Desktop grid is inset / message / figure; on phone the figure wraps to its own row under the inset and message.
- **Work area:** 24px phone / 40px desktop horizontal inset, 40px vertical. Tables cap at 56rem wide; cells 12px vertical, 16px gap.
- **Breakpoint:** one, at 768px (Tailwind `md`). Below it the inset shrinks from 112px to 64px, pictograms from 64px to 40px, tab key hints and status-bar key hints hide, and the tab strip scrolls horizontally with its right edge masked to a fade.

## Elevation & Depth

None. The system is completely flat: no box-shadows, no tonal layering, no blur. Separation comes from the colour triad (black chrome, yellow band, white ground) and from rules: 2px black under table headers, 1px Quiet Well between rows.

### Named Rules

**The Flat Sign Rule.** Signs are printed plates. Nothing lifts, glows or casts a shadow, at rest or in any state.

## Shapes

Square corners everywhere (0px): sign band, inset, key caps, offline flag. Borders are straight hairlines or solid bars (4px tab underline, 2px header rule, 1px row rule, 1px currentColor key-cap outline). Pictograms are authored SVG on a 24-unit grid, a single 2.5 stroke with square caps, white on the black inset.

## Components

### Sign Band (signature)

The one yellow element per screen, an `aria-live` region labelled "Next action".

- **Structure:** black square inset with a white pictogram (arrow for "go", alert stroke for "fix"), then message (Display) over detail (Title), then figure (Figure) with its label, right-aligned on desktop.
- **Colour:** Sign Yellow ground, Sign Black text; the inset is Sign Black with white strokes.
- **Behaviour:** content swaps by hard cut on refresh. No entrance, no transition.

### Navigation (top bar tabs)

- **Style:** Hind 600 at body size on Sign Black, wordmark "DOCK/OPS" at 1.125rem bold left.
- **Current:** white text with a 4px Sign Yellow underline running the full tab height edge; `aria-current="page"`.
- **Pending:** Dim Sign text, `aria-disabled`, with its future key shown as a key hint on desktop and a screen-reader note naming the build step that brings it.
- **Mobile:** horizontally scrolling strip, right edge faded with a mask.

### Status Bar

- **Style:** Sign Black, Dim Sign 14px text, sticky to the viewport bottom.
- **Content:** key hints left (desktop only), service health in mono right ("web ok"), version in mono at the far right.
- **Offline:** the failing service's state becomes a filled Exception Red flag with white bold "offline".

### Key Hint

Mono 12px cap with a 1px currentColor outline and 6px horizontal padding, square. It takes the colour of the text around it, so it works on black chrome and white alike.

### Tables

- **Header:** Label style, 2px Sign Black bottom rule.
- **Rows:** 1px Quiet Well bottom rule, 12px vertical padding; first column 600 weight, code columns in mono 14px.
- **Status cell:** plain text when healthy; bold Exception Red when not.

### Focus

3px solid Sign Black outline, 2px offset, on light surfaces; the same ring in Sign Yellow inside black chrome (`data-surface="dark"`).

### Not yet built

Inputs (contract: 2px black borders, square), buttons, wells on Quiet Well, panels on Panel Frame, and the contract's 90ms two-step state change have no shipped implementation. The first screen that needs one sets it; record it then.

## Do's and Don'ts

### Do:

- **Do** give every screen exactly one sign band that states the single next action, with a pictogram inset and a figure.
- **Do** mark the current tab with the 4px Sign Yellow underline and nothing else.
- **Do** set every code, command, check, ID and version in JetBrains Mono with tabular figures.
- **Do** put Exception Red behind white bold text on black chrome, or as bold red text on white.
- **Do** keep Dim Sign (#9a9a9a) on black only.
- **Do** draw new pictograms as SVG on the 24-unit grid, 2.5 stroke, square caps, white on the black inset.
- **Do** change state by hard cut.
- **Do** show key hints next to every keyboard-reachable target on desktop.

### Don't:

- **Don't** use Sign Yellow for decoration, headings, hover states, badges or a second band.
- **Don't** put Exception Red on yellow.
- **Don't** round corners, add shadows, or animate, fade or ease any state change.
- **Don't** add a sidebar, KPI tiles or pill-shaped status chips.
- **Don't** use icon fonts, emoji or text glyphs as icons.
- **Don't** set prose or labels in mono, or codes in Hind.
