# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A small team (2-5 people) at a used-book business. Some work seated at a packing bench with a laptop or monitor, a USB barcode scanner and a label printer: they scan books in, grade them, shelve them, pack and ship. Others walk the shelves with a tablet or phone, using the camera to scan while picking orders. A supervisor reviews and approves actions the AI ops agent proposes.

## Product Purpose

DOCK/OPS is the warehouse console for that business: items are scanned in, orders move through a strict shipping state machine (received → listed → reserved → picked → packed → shipped → delivered, with exception and requeue), labels are printed, and an AI ops agent helps find and fix stuck parcels with human approval. Success for the operator: scan-to-saved in under 3 seconds with zero mouse, and no parcel silently stuck.

It is also a portfolio project. Its first audience is a hiring reviewer skimming the README GIF and screenshots in about ten seconds; when reviewer first impression and operator realism conflict, the first look wins, but it must still behave like production software.

## Positioning

A console built around the physical rhythm of a book bench: scanner bursts, condition grades 1-4, shelf codes, a pick list sorted by shelf, and an AI agent that can only propose, never act, until a human approves. The state machine is enforced in both the app and Postgres.

## Operating Context

- USB scanners act as keyboards: fast keystroke bursts ending in Enter. Camera scanning on tablet/phone via @zxing/browser.
- 4x6 inch shipping labels printed as PDF.
- Bench work is keyboard-first: every action reachable by keyboard, with visible key hints. Picking on tablet/phone is touch-first.
- Carrier tracking events arrive from a tracker service; some parcels go stuck or into exception.
- Supervisor approval flow for agent proposals (mark_exception, requeue), all logged to an audit table.

## Capabilities and Constraints

- Screens: intake (scan ISBN, Open Library lookup with manual fallback, condition keys 1-4, shelf, Enter to save, `u` to undo), orders view, pick list sorted by shelf, label PDF, AI ops agent chat with Approve/Reject.
- Stack fixed: Next.js App Router, TypeScript strict, Tailwind v4.
- Terminology: item, order, shipment, tracking event, condition grade (1-4), shelf, pick list, exception, requeue, proposal.
- No gratuitous animation.
- Undecided: i18n (Czech/English is a stretch goal), auth roles (stretch).

## Evidence on Hand

No real customers, sales figures, logos or testimonials exist. Seed data is synthetic (~200 items, ~50 orders). Do not invent business metrics or claims.

## Product Principles

1. The scanner is the primary input: nothing on screen may steal focus from the scan field on intake.
2. State is always visible: an order's status and what can happen next are never hidden behind a click.
3. The agent proposes, people decide: agent actions look like proposals until approved.
4. Readable in ten seconds: a reviewer understands what the product does from one screenshot.

## Accessibility & Inclusion

WCAG 2.2 AA: AA contrast, visible focus states, full keyboard access, reduced-motion support, touch targets of at least 24px (comfortably larger on picking screens). Normal indoor lighting.
