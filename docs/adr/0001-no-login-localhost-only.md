# 1. No login: localhost only

Status: accepted, 2026-12-09

## Context

DOCK/OPS runs on a warehouse PC for one small team. A login system (users, passwords, sessions, roles) is a
large piece of work and a large attack surface of its own. Without one, though, any web page the operator has
open could make the browser send requests to `localhost`. It cannot read the answers, but a write would land.

## Decision

No login in the MVP. Instead:

- Every port binds to `127.0.0.1` only (`infra/docker-compose.yml`, `infra/k8s/kind.yaml`).
- Writes refuse a foreign `Origin` header, and accept only `Content-Type: application/json`. A cross-site page
  can send that only after a CORS preflight, which the API never approves (`lib/api/http.ts`).
- Every request must be addressed to an allowed `Host`. That stops DNS rebinding, where a page on an
  attacker's domain resolves to 127.0.0.1 (`proxy.ts`).
- The two tracker endpoints accept the internal name `web:3000` only with a valid HMAC signature (see
  [ADR 5](0005-tracker-as-a-go-service.md)).

## Consequences

- Anyone with a shell on the warehouse PC is trusted. That is acceptable for one machine, and wrong for
  anything reachable over a network.
- Audit rows record `decided_by: "supervisor"`, because there is no user to name (`lib/audit.ts`).
- Moving to a hosted setup means adding a login first. The Origin and Host checks stay useful behind it.
