---
version: 1
slug: "apps-web-src-app-layout-tsx"
primary_target: "apps/web/src/app/layout.tsx"
related_targets: ["apps/web/src/app/page.tsx"]
---

# Surface: app shell (apps/web layout + every operate screen)

Mode: Operate. Audience: small warehouse team at a bench (keyboard, USB scanner) and walking shelves with tablets/phones; hiring reviewers judging a README GIF in ten seconds. Task: know the single next thing to do on every screen, without reading a table first. Constraints: WCAG 2.2 AA, keyboard-first at the bench, touch-first when picking, no gratuitous motion. Step 1 ships only the shell (sign band, top nav, status bar, tokens); screens inherit it in steps 4-7.

## Direction contract

THESIS: Every screen is a junction in a terminal: one yellow sign band says where to go next, the work sits beneath it. Refuses the grey admin dashboard (sidebar, KPI tiles, pill soup) and the retro-terminal costume.

OWN-WORLD: Sign yellow #FFCC00 reserved for "your next action" (the sign band, held/act-now flags, the current tab marker); sign black #0B0B0B for type, header, status bar and pictogram insets; white work ground; panel frame #1A1A1A; surface grey #E6E6E6 for quiet wells; exception red #C4271A. Humanist sans (Hind) in sentence case, numbers monumental; every code in tabular mono (JetBrains Mono). Square corners, black 2px borders on inputs, black square insets holding white SVG arrows.

STORY: The operator glances at the sign, knows the next action and where (shelf, order, parcel), acts by key or touch, and the sign re-signs itself.

FIRST VIEWPORT: 52px black top bar (wordmark left, tabs with key hints, current tab marked yellow). Below it a full-width yellow sign band ~200px: black inset arrow square left, the message at 44px bold with a 20px detail line, a monumental figure right (shelf code, held count). Work area on white below. 32px black status bar pinned bottom with key hints and service health.

FORM: International airport sign system (catalog challenger, chosen over the assigned Transit Line; my list position: n/a, dealt challenger). seed:12c7d489e69dd1f2. Signature move: the sign band names the single next decision and changes by hard cut, never easing. Kept from declined hands: tabular mono for every code; one type family on a strict size ladder; 90ms two-step state changes; on phones one pick fills the screen.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
