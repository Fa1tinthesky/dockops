---
version: 1
slug: "src-app-intake-page-tsx"
primary_target: "src/app/intake/page.tsx"
related_targets: ["src/app/intake"]
---

# Surface: intake (apps/web/src/app/intake)

Mode: Operate. Audience: one operator seated at the bench with a USB scanner (primary) or a phone camera (fallback). Task: scan, confirm the book, grade 1-4, shelf, price, Enter; next book. Success: scan-to-saved in under 3 seconds with no mouse, and a wrong Open Library match is caught before saving. Confirmed by the user: bench + scanner first; the found book is the focus during a burst. Inherits the app shell contract (layout.tsx brief): header, one sign band, status bar.

## Direction contract

THESIS: You confirm the book by looking at the copy it will become: a copy card with shelf code, cover, title, grade and price fills in as you work. Refuses the generic two-column CRUD form with a toast.

OWN-WORLD: Terminal Yellow as recorded in DESIGN.md. The copy card is a 3px ink-bordered plate: black head strip with the shelf code in large white mono and its decoded aisle/bay/level; white body with cover, title, author, grade line and price in large mono; a real EAN-13 of the ISBN (bwip-js) at the foot. Grade keys are square bordered key plates, selected = solid ink.

STORY: The sign band says the single next step and re-signs by hard cut at each step (scan, grade, price then Enter, saved). The card proves the lookup; Esc throws a wrong match away. Ctrl Z twice withdraws the last copy.

FIRST VIEWPORT: Shell header with Intake current; sign band (inset arrow, message, figure = copies added this session). Left column ~620px: ISBN with No ISBN [N] and Camera [C] buttons, title, authors, grade keys 1-4, shelf + price, Save [Enter]; session list under the form. Right: the copy card, sticky. Phone: card compact above the form.

FORM: Label preview, dealt structure (my list position 5 of 7). seed:1acfb1a16904fc64. Signature move: the copy card assembling itself field by field as the operator works. Deviation agreed in chat: titled copy card, not a printed label (step 5 prints shipping labels only).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
