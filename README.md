# DOCK/OPS

A warehouse console for a used-book seller. Operators scan books in, move orders through a strict shipping
state machine and print labels. A simulated carrier sends tracking scans, and an AI ops agent helps find
stuck parcels; every change it suggests waits for a person to approve it.

The operator works keyboard first. The promise from [PRODUCT.md](PRODUCT.md): scan to saved in under 3
seconds with zero mouse, and no parcel silently stuck.

![Intake: a scanned book with its copy card](docs/screens/intake.png)

| Orders                                                                            | Agent                                                                   |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Orders: one order in exception with its carrier scans](docs/screens/orders.png) | ![Agent: an open proposal waiting for approval](docs/screens/agent.png) |

![Grafana: stuck parcels, orders by status and API traffic](docs/screens/grafana.png)

## Measured

| What                         | Result                          | How                                                                                                                                                                                              |
| ---------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scan to saved, keyboard only | 316 to 384 ms (limit 3 s)       | `make e2e`: Playwright in Chrome. Open Library is stubbed, so the time is the app's own; a real lookup adds Open Library's response time. A fixture fails any test that sees a mouse press.      |
| API under a warehouse shift  | 285 req/s, p95 13 ms, 0% failed | `make load`: k6, 20 virtual operators for 1 min 45 s against the kind deployment, reads plus 1,001 intake-to-packed write flows. It shows latency at that load; the app never reached its limit. |
| Pod replaced under traffic   | 0 of 60 requests failed         | `make k8s-smoke`: deletes a web pod while requests keep coming.                                                                                                                                  |
| Agent eval                   | 7 of 7 scenarios                | `make eval`: the real Gemini on a throwaway database, including off-topic and prompt-injection cases.                                                                                            |

## What is in it

- Web (`apps/web`): Next.js 16, React 19, TypeScript, Tailwind. Six screens: Board, Intake, Orders, Pick,
  Labels (4×6 PDF) and Agent. A versioned REST API under `/api/v1` with problem+json errors and an OpenAPI
  document at `/api/v1/openapi.json`.
- Database: Postgres 17 with plain SQL migrations (`supabase/migrations`, Supabase CLI compatible). A
  trigger enforces the order state machine, so no client can skip a step.
- Tracker (`services/tracker`): a Go service playing the carrier. It sends signed tracking webhooks, and
  some parcels fail or go silent on purpose.
- Ops agent: Gemini with tool calls, streamed to the screen as NDJSON. It has read tools and two tools that
  can only propose a change.
- Observability: JSON logs (pino, Go slog) shipped to Loki by Alloy, Prometheus metrics for API latency,
  stuck parcels, lookups and the agent, a provisioned Grafana dashboard and three alert rules.
- Kubernetes: a kustomize base plus a kind overlay, with probes, a pause before shutdown, non-root
  containers and read-only filesystems.
- CI (GitHub Actions): lint, types, unit, SQL and API tests, the browser tests, image builds and a deploy
  to a throwaway kind cluster. The agent eval runs on demand.

```mermaid
flowchart LR
  op([Operator]) --> web[Next.js web + API]
  web --> pg[(Postgres)]
  tracker[Go tracker] -- signed poll and webhooks --> web
  web -- tool calls --> gemini[Gemini]
  web -- ISBN lookup --> ol[Open Library]
  prom[Prometheus] -. scrape .-> web
  prom -. scrape .-> tracker
  alloy[Alloy] -. logs .-> loki[Loki]
  grafana[Grafana] --> prom
  grafana --> loki
```

## Run it

You need Docker, Node 24 with pnpm, and Go 1.27 for `make dev` and the tracker's tests. Start with
`cp .env.example .env`. Every value has a local default, and only the agent needs `GEMINI_API_KEY`.

```sh
make up        # whole stack: web :3000, Grafana :3001 (admin/admin), Prometheus :9090
make dev       # Postgres in Docker, web and tracker on the host with hot reload
make k8s-up    # the same app on a local kind cluster: web :8000 (needs kind and kubectl)
make help      # every target
```

Tests:

```sh
make lint       # Prettier, ESLint, TypeScript, gofmt, go vet
make test       # unit tests: Vitest and go test -race
make test-db    # SQL tests on a throwaway database
make test-api   # API integration tests on a throwaway database
make e2e        # browser tests, keyboard only (installed Chrome)
make load       # k6 load test (k6 on PATH)
make eval       # agent eval against the real Gemini
make k8s-smoke  # checks the kind deployment
```

Every test that writes uses its own throwaway database, so demo data stays as it is.

## Design decisions

1. [No login: localhost only](docs/adr/0001-no-login-localhost-only.md)
2. [The database enforces the order state machine](docs/adr/0002-database-enforces-the-state-machine.md)
3. [Idempotency keys only where a repeat would create something](docs/adr/0003-idempotency-keys-on-creates-only.md)
4. [The agent proposes, a person approves](docs/adr/0004-agent-proposes-a-person-approves.md)
5. [The carrier tracker is a separate Go service with signed webhooks](docs/adr/0005-tracker-as-a-go-service.md)

The visual system ("Terminal Yellow", one sign band per screen, codes in mono) is in [DESIGN.md](DESIGN.md).

## Known limits

- No login ([ADR 1](docs/adr/0001-no-login-localhost-only.md)). That is safe on one warehouse PC; a networked
  setup needs a login first.
- An exception records the order's previous state but no reason.
- Pick ticks live in the page: a reload forgets a half-picked order.
- Camera scanning opens and loads, but has not decoded a barcode from a real camera yet.
- One parcel per order.
- The one-shot `migrate` container finishes before Alloy discovers it, so its logs never reach Loki.
- Alerts show on Prometheus's Alerts page and the dashboard. No Alertmanager sends them anywhere else.

Smaller shortcuts are marked in the code: `grep -rn "shortcut:"` lists them, each with when to fix it.
