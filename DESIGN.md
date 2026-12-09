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
  plate-code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 1
  plate-title:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.25
  plate-line:
    fontFamily: "Hind, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
  plate-figure:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "3rem"
    fontWeight: 700
    fontFeature: "tnum"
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
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "44px"
    padding: "0 12px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.none}"
    height: "48px"
    padding: "0 20px"
  button-primary-hover:
    backgroundColor: "{colors.frame}"
  button-secondary:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "44px"
    padding: "0 12px"
  button-secondary-hover:
    backgroundColor: "{colors.well}"
  grade-key-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.none}"
  copy-card:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "24px"
  copy-card-head:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    padding: "16px 24px"
  route-stop:
    backgroundColor: "{colors.ground}"
    size: 20px
  route-stop-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    typography: "{typography.code}"
  row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  row-detail:
    backgroundColor: "{colors.well}"
    padding: "12px 16px 16px"
---

# Design System: DOCK/OPS

## Overview

**Creative North Star: "The Terminal Junction"**

Every screen is a junction in an airport terminal. One yellow sign band across the full width names where to go next; the work sits beneath it on white, and black chrome frames the top and bottom like the housings of overhead signage. The operator reads the sign, acts by key or touch, and the sign re-signs itself: the Board refreshes from the server every 10 seconds, and Intake re-signs at every step of a copy (scan, grade, shelf, price, save). Either way the band swaps content outright.

The system is flat, square and high-contrast. Hierarchy comes from scale and from the yellow/black/white triad, never from shadow, tint or rounding. Type is one humanist sans (Hind) in sentence case on a short, steep ladder: monumental figures and a 44px message on the sign, ordinary sizes for the work. Anything an operator might type, scan or compare (service checks, commands, versions, ISBNs, shelf codes, copy IDs, prices, and later order IDs) is set in JetBrains Mono. Confirmed rejections from the direction: the grey admin dashboard (sidebar, KPI tiles, pill soup) and the retro-terminal costume.

State changes are hard cuts. Nothing in the shipped shell transitions, fades or eases.

**Key Characteristics:**

- One sign-yellow band per screen, naming the single next action.
- Sign-black chrome: 52px top bar with tabs and key hints, 32px pinned status bar with key hints and live service health.
- White work ground and hairline rules. The only framed boxes are plates (the copy card and the camera panel) and form controls; there are no decorative cards.
- Authored stroke pictograms, white on a black square inset.
- Codes in tabular mono; numbers monumental.
- Square everything; no shadows; no motion.

## Colors

A three-colour sign triad (yellow, black, white) plus one exception red; greys only serve chrome and rules.

### Primary

- **Sign Yellow** (`sign`): reserved for "your next action". Shipped uses: the sign band background, the 4px underline marking the current tab, and the focus ring on black chrome. Also the text-selection highlight. Held/act-now flags on later screens may use it; nothing else may.

### Neutral

- **Sign Black** (`ink`): all type on white and on yellow, the top bar, the status bar, the pictogram inset, the 2px rule under table headers, the focus ring on light surfaces, input and button borders, the primary button, the selected grade key, and the plate frame and head strip.
- **Work White** (`ground`): the page ground beneath the sign, and text on black chrome and on the alert flag.
- **Panel Frame** (`frame`): the scrollbar thumb, and the hover and disabled fill of controls on black (the primary button, tabs, the camera panel's Close). No panel uses it yet.
- **Quiet Well** (`well`): the 1px hairline between table rows, the scrollbar track, the hover fill of light controls (secondary buttons, grade keys), the fill of a read-only field, and the cover slot of a copy card that has no cover.
- **Dim Sign** (`muted`): secondary text on black only: pending tabs and status-bar text. On white it fails contrast (about 2.8:1); never use it there.

### Tertiary

- **Exception Red** (`alert`): an exception or outage. On black chrome it is a filled flag with white bold text; on white it is bold red text (Offline in the services table, a field's error line, the camera's refusal message) or the 2px border of an invalid field. It never sits on yellow; when an outage is the next action, the sign band carries it in yellow/black with the alert pictogram.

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
- **Field label** (Hind 600, 0.875rem, sentence case) above every input, with help text in Hind 400 0.875rem beneath it. Typed values are 1.125rem, in mono when they are codes (ISBN, shelf, price).

### Plate scale

The copy card is a plate read from arm's length at the bench, so it carries its own sizes. They are the only sizes off the ladder above; use them only on plates.

- **Plate code** (JetBrains Mono 700, 3.75rem desktop / 1.875rem phone, line-height 1): the shelf code in the head strip.
- **Plate title** (Hind 700, 2.5rem desktop / 1.5rem phone, tight leading, balanced wrap): the book title. It sits deliberately between Headline and Display so it never ties with the sign's h1.
- **Plate line** (Hind 600, 1.25rem desktop / 1.125rem phone): author and year, and the grade line (at 400 with the grade number in mono 700).
- **Plate figure** (JetBrains Mono 700, 3rem desktop / 1.875rem phone, tabular, word-spacing -0.3em): the price.

### Named Rules

**The Code Is Mono Rule.** Every identifier, command, check, version, key name or scan value is set in JetBrains Mono, including inline inside a Hind sentence ("Shelf code, like `B-07-3`", "Press `Esc`"). Prose and labels never are: a placeholder such as "No shelf" is prose, so it is Hind even where the code would be mono.

**The Sentence Case Rule.** Messages, headings, tabs and labels are sentence case. The single exception in the build is table column headers (uppercase, tracked), which act as column signage.

## Layout

Vertical stack: 52px black top bar, full-width sign band, white work area, 32px black status bar made sticky at the bottom of the viewport. There is no sidebar.

- **Chrome inset:** 16px phone, 24px desktop. Tabs: 12px phone / 16px desktop horizontal padding, 4px top padding to sit optically above the 4px underline.
- **Sign band:** 24px padding and 24px column gap on phone; 40px horizontal, 32px vertical padding and 40px column gap on desktop. Desktop grid is inset / message / figure; on phone the figure wraps to its own row under the inset and message.
- **Work area:** 24px phone / 40px desktop horizontal inset, 40px vertical. Tables cap at 56rem wide; cells 12px vertical, 16px gap.
- **Task screens (Intake):** below 1024px one column, plate first, then the form, then the session list, 24px apart. From 1024px two columns 40px apart: the form left, capped at 38rem, and the plate right with the session list directly under it. Form fields stack 16px apart.
- **Sticky bar clearance:** `html` has 2rem bottom scroll padding, so a field focused by script or Tab never hides behind the status bar (WCAG 2.4.11).
- **Breakpoints:** the main one is 768px (Tailwind `md`). Below it the inset shrinks from 112px to 64px, pictograms from 64px to 40px, every key cap hides (a phone has no keyboard), plates drop their barcode, and the tab strip scrolls horizontally with its right edge masked to a fade. Two more are used only where content demands them:
  - **640px (`sm`):** grade keys go from 2×2 to one row of 4, and the No ISBN / Camera buttons move beside the ISBN field instead of under it.
  - **1024px (`lg`):** task screens go to two columns, and the status bar shows its key hints (below this they would wrap the 32px bar).

## Elevation & Depth

None. The system is completely flat: no box-shadows, no tonal layering, no blur. Separation comes from the colour triad (black chrome, yellow band, white ground) and from rules: 2px black under table headers, 1px Quiet Well between rows.

### Named Rules

**The Flat Sign Rule.** Signs are printed plates. Nothing lifts, glows or casts a shadow, at rest or in any state.

## Shapes

Square corners everywhere (0px): sign band, inset, key caps, offline flag. Borders are straight hairlines or solid bars (4px tab underline, 3px plate frame, 2px header rule, 2px control border, 1px row rule, 1px currentColor key-cap outline). Pictograms are authored SVG on a 24-unit grid, a single 2.5 stroke with square caps, white on the black inset.

## Components

### Sign Band (signature)

The one yellow element per screen, an `aria-live` region labelled "Next action".

- **Structure:** black square inset with a white pictogram (arrow for "go", alert stroke for "fix"), then message (Display) over detail (Title), then figure (Figure) with its label, right-aligned on desktop.
- **Colour:** Sign Yellow ground, Sign Black text; the inset is Sign Black with white strokes.
- **Behaviour:** content swaps by hard cut on refresh or at each step of a task. No entrance, no transition.
- **Confirmations:** a destructive key action is confirmed in the band, not a dialog: the first press turns the band to the alert pictogram with the question ("Withdraw copy 193?") and the keys that answer it; the second press acts, Esc or any other key cancels.
- **Refusals:** when the server refuses a step, the band turns to the alert pictogram with the server's title as the message and its reason as the detail ("No shipping label", "Print a label for order 10025 before shipping it.").
- **Code figures:** when the figure is a code (an order ID, a shelf), it is set in mono one step smaller (`figureMono`).

### Navigation (top bar tabs)

- **Style:** Hind 600 at body size on Sign Black, wordmark "DOCK/OPS" at 1.125rem bold left.
- **Current:** white text with a 4px Sign Yellow underline running the full tab height edge; `aria-current="page"`.
- **Pending:** Dim Sign text, `aria-disabled`, with its future key shown as a key hint on desktop and a screen-reader note naming the build step that brings it.
- **Mobile:** horizontally scrolling strip, right edge faded with a mask.

### Status Bar

- **Style:** Sign Black, Dim Sign 14px text, sticky to the viewport bottom.
- **Content:** the current screen's key hints left (from 1024px), service health in mono right ("web ok"), version in mono at the far right. Nothing in the bar wraps.
- **Offline:** the failing service's state becomes a filled Exception Red flag with white bold "offline".

### Key Hint

Mono 12px cap with a 1px currentColor outline and 6px horizontal padding, square. It takes the colour of the text around it, so it works on black chrome and white alike. Hidden below 768px; the target it labels also carries `aria-keyshortcuts`.

### Tables

- **Header:** Label style, 2px Sign Black bottom rule.
- **Rows:** 1px Quiet Well bottom rule, 12px vertical padding; first column 600 weight, code columns in mono 14px.
- **Status cell:** plain text when healthy; bold Exception Red when not.
- **Withdrawn row:** the title struck through, followed by "withdrawn" in bold ink. Not red: a withdrawal is a decision, not a fault.
- **Queue table (Orders, and the screens built on its frame):** a work queue, oldest first. The arrow keys select a row; the selected row is solid Sign Black with white text (`data-surface="dark"`, so its focus ring is yellow), and focus follows it. Under it a detail row opens on Quiet Well, closed by a 2px Sign Black rule, holding the row's contents and its actions: the primary step with its Enter hint and a secondary with its key. A step the screen knows is blocked shows a plain sentence saying why, in place of the primary button. Once an order has a parcel, the detail row lists its carrier scans under the address, newest first: the time in mono ("9 Dec, 14:05", Prague time) in a fixed 13ch column, then the scan in words. A failed delivery is set in Exception Red, semi-bold. A row the page has just moved is hidden at once, so the next Enter acts on the next row.
- **Pick walk (Pick):** the same queue frame without a detail row, sorted by shelf. Each row leads with a tick box: a native checkbox drawn as a 24px square with a 2px current-colour border, filled when ticked, inside a 44px tap target; focus follows the selection, so Space ticks natively. A ticked copy's title is struck through; when an order's last copy is ticked the order is marked picked and its rows leave the walk. The sign band names the next shelf ("Go to shelf `A-09-3`"). In print, the chrome, sign band and key hints drop away and the selected row prints plain, leaving a dated paper pick sheet with empty boxes.
- **Label desk (Labels):** the queue frame over packed orders. The detail row holds the courier keys, the grade keys' plate (2px Sign Black border on white, number in mono over the name, solid Sign Black when chosen, keys `1` to `5`), then the primary step: print the label (Enter), which opens the 4x6 PDF in a new tab; once bought, Mark shipped (`S`) is primary and Reprint label is secondary. The sign band follows the selected order: choose a courier, print its label, ship it.

### Route strip (signature, Orders)

The state machine drawn once, as the Orders filter. A 4px Sign Black rule joins square stops (20px, 4px Sign Black border, white) from Received to Delivered; Exception sits off the end of the line with its border, count and label in Exception Red. Each stop shows its count in mono at 1.75rem over its label and key hint (`1` to `8`). The current stop is filled Sign Black with its count inverted. Below `md` the strip scrolls sideways under the same right-edge fade as the tabs and opens scrolled to the current stop.

### Focus

3px solid Sign Black outline, 2px offset, on light surfaces; the same ring in Sign Yellow inside black chrome (`data-surface="dark"`).

Grade keys show the same ring on their whole plate: the radio inside is visually hidden, and the plate draws the ring when the radio has visible focus.

### Inputs

44px tall, 2px Sign Black border, square, white, 12px horizontal padding, 1.125rem text. Label above, help text below. Invalid: Exception Red border, and the help line turns bold red. Read-only: Quiet Well fill. A unit (Kč) sits inside the right edge in mono, outside the field's value.

### Buttons

- **Primary:** one per form. Sign Black fill, white Hind 700 at 1.125rem, 48px tall, full width of the form, with its key hint. Hover and disabled: Panel Frame. A busy primary says what it is doing ("Saving").
- **Secondary:** 44px tall, 2px Sign Black border, white, Hind 600, its key hint inside. Hover: Quiet Well.

### Grade keys

Native radios drawn as key plates in a row: 2px Sign Black border, the key number in mono 700 at 1.25rem over its name in Hind 600 at 0.875rem. Selected: solid Sign Black with white text. Hover: Quiet Well. Each answers to its number key.

### Copy card (plate)

A preview of the copy as it will exist in stock, filling in field by field. 3px Sign Black frame on white.

- **Head strip:** Sign Black, the shelf code in Plate code at left and the decoded "Aisle B · bay 07 · level 3" in Hind 600 at right (Dim Sign while empty).
- **Body:** cover at 2:3 (152px desktop / 72px phone) beside title, author · year, grade line and price. No cover: a Quiet Well slot carrying the title and "No cover".
- **Foot (desktop only):** a real EAN-13 of the ISBN, 64px tall, left-aligned over the ISBN in mono. A book entered without an ISBN says so here instead.
- **Empty slots:** an ink em dash ("—", "— Kč"), never placeholder words that could read as data. The grade slot adds ", press 1 to 4" on desktop.
- On desktop the plate sits top right with the session list under it; on phones it comes first, above the form.

### Camera panel

Replaces the copy card while open, in the same 3px frame: a Sign Black head with "Camera scan" (Headline weight at 1.25rem) and a Close button with its Esc hint, then the live video at 4:3 and one line of instruction. A refusal or missing camera replaces the video with a bold red sentence saying what to do instead.

### Not yet built

Panels on Panel Frame and the contract's 90ms two-step state change have no shipped implementation. The first screen that needs one sets it; record it then.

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
- **Do** show an unfilled plate slot as an ink em dash.
- **Do** confirm a destructive key action in the sign band (alert pictogram, press again to act, Esc to keep).

### Don't:

- **Don't** use Sign Yellow for decoration, headings, hover states, badges or a second band.
- **Don't** put Exception Red on yellow.
- **Don't** round corners, add shadows, or animate, fade or ease any state change.
- **Don't** add a sidebar, KPI tiles or pill-shaped status chips.
- **Don't** use icon fonts, emoji or text glyphs as icons.
- **Don't** set prose or labels in mono, or codes in Hind.
- **Don't** use the plate scale outside a plate, or frame anything as a box that is not a plate or a control.
