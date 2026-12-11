# 3. Idempotency keys only where a repeat would create something

Status: accepted, 2026-12-11

## Context

Warehouse Wi-Fi drops replies. When a reply is lost, the screen cannot know whether its request went through,
so it retries. For some requests a retry is harmless. For others it duplicates work.

## Decision

- `POST /api/v1/items` and `POST /api/v1/orders` accept an `Idempotency-Key` header. A repeat with the same key
  returns the first result (200) instead of creating a second copy or order. Intake sends one key per copy.
- Order transitions and withdrawals take no key. A repeat of "move 10012 to packed" finds the order already
  packed, and the state machine answers a clean 409 ([ADR 2](0002-database-enforces-the-state-machine.md)).
  The screen then reloads and shows the order's real state.

## Consequences

- A lost reply during intake never puts the same book on the shelf twice.
- Fewer moving parts: no key storage for requests that are safe to repeat anyway.
- Known limit, marked `shortcut:` in `lib/orders.ts`: a replay with the same key but a different body returns
  the first order instead of refusing. Storing a hash of the request would close it.
