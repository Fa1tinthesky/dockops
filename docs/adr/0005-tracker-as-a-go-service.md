# 5. The carrier tracker is a separate Go service with signed webhooks

Status: accepted, 2026-12-09

## Context

Shipped parcels need carrier scans (picked up, in transit, delivered, failed). Real carriers push these as
webhooks. The demo needs a carrier that behaves like one: on its own schedule, sometimes failing, sometimes
going silent.

## Decision

- `services/tracker` is a small Go service. It polls web for parcels in flight and sends each one's next scan
  to `POST /api/v1/tracking-events`, the way a carrier webhook would. The last digit of the tracking number
  decides a parcel's fate: 0 goes silent (stuck), 1 fails with address unknown, 2–9 are delivered.
- Both directions are signed Stripe-style: `t=<unix seconds>,v1=<HMAC-SHA256 of "t.body">`, with a 5-minute
  window against replays (`lib/api/signature.ts`). The shared secret comes from `TRACKER_WEBHOOK_SECRET`.
- It runs as one replica, replaced with Recreate in Kubernetes, because two trackers would send every scan
  twice.

## Consequences

- Web handles carrier events exactly as it would from a real carrier. Swapping in a real one means writing an
  adapter, not changing web.
- A second language in the repo. It is small, has its own tests (`go test -race`) and a distroless image.
- Known limit: the signature does not bind method or path, only the timestamp and body.
