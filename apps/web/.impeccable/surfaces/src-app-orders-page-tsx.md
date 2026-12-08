---
version: 1
slug: "src-app-orders-page-tsx"
primary_target: "src/app/orders/page.tsx"
related_targets: ["src/app/orders"]
---

# Surface: orders (apps/web/src/app/orders)

Mode: Operate. Audience: the bench operator and the supervisor, at a laptop or monitor, keyboard first. Task: see where every order stands, work the oldest order in a status forward one legal step at a time, send a broken one to exception and requeue it once fixed. Success: no order silently stuck; Enter, Enter, Enter clears a queue without the mouse. Inherits the app shell (header, one sign band, status bar). The frame is reused by Pick (P) and Labels (L): sign band, then a full-width table whose selected row opens inline with its keys.

## Direction contract

THESIS: The state machine is drawn once, as a route line of stops with live counts, and it is the filter. Refuses the generic status dropdown over a paginated CRUD table, and refuses a kanban board that hides the strict order of steps.

OWN-WORLD: Terminal Yellow as recorded in DESIGN.md. Route line: 4px ink rule with square stops (white with 4px ink border; current stop solid ink with its count inverted); exception sits off the end of the line in Exception Red. Counts in JetBrains Mono at 28px. Table: ruled, 2px ink head rule, mono order codes, shelves and times; the selected row is solid ink with white text and its detail row (copies by shelf, shipment) opens under it on Well grey with ink action buttons and key caps.

STORY: The sign band names the one status that needs a person now (exception first, then the earliest step with orders waiting) and the stop opens on it. Arrow keys walk the oldest-first queue; Enter takes the legal next step (or requeues an exception); X asks once in the sign band, X again sends to exception, Esc keeps. A refused step (shipping without a label) re-signs as an alert with the server's reason.

FIRST VIEWPORT: Shell header with Orders current; sign band (pictogram, message, figure = orders in that status). Route strip of eight stops, keys 1-8, under the band. Full-width table: Order, Customer, City, Copies, First shelf, Waiting, Next step; selected row expanded inline. Status bar: arrows, 1-8, Enter, X.

FORM: Route strip and table, dealt structure (my list position 3 of 7). seed:c0badb1bf900d5d7. Signature move: the route line of the state machine, the one place the strict order of steps is visible, doubling as the filter.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
