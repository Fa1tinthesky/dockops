# Every target runs from the repo root. `make help` lists them.
COMPOSE := docker compose -f infra/docker-compose.yml $(if $(wildcard .env),--env-file .env)
TRACKER := services/tracker
# For processes on the host (make dev, make test-api). Matches the compose defaults; override if you changed
# user, port or database name in .env. The password comes from .env as PGPASSWORD, outside the URL, so any
# characters work (sed rather than include: make would read a # in the value as a comment).
export DATABASE_URL ?= postgres://dockops@localhost:5433/dockops
export PGPASSWORD ?= $(or $(shell sed -n 's/^POSTGRES_PASSWORD=//p' .env 2>/dev/null),dockops)
# kind and kubectl may live in ~/.local/bin; sudo resets PATH, so add the invoking user's one back.
SUDO_HOME := $(if $(SUDO_USER),$(shell getent passwd $(SUDO_USER) | cut -d: -f6))
export PATH := $(PATH)$(if $(SUDO_HOME),:$(SUDO_HOME)/.local/bin)
KUBECTL := kubectl --context kind-dockops -n dockops

.PHONY: help dev test test-db test-api eval lint fmt up down migrate seed db-reset k8s-up k8s-smoke k8s-down load e2e

help: ## List targets
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  %-9s %s\n", $$1, $$2}'

# Only for the host processes of make dev: exported globally it would also override .env for docker compose.
dev: export TRACKER_WEBHOOK_SECRET ?= dockops-dev
dev: export GEMINI_API_KEY ?= $(shell sed -n 's/^GEMINI_API_KEY=//p' .env 2>/dev/null)
dev: ## Postgres in Docker (migrated); web and tracker on the host with hot reload
	$(COMPOSE) run --rm migrate
	trap 'kill 0' INT TERM EXIT; pnpm --filter web dev & (cd $(TRACKER) && go run ./cmd/tracker) & wait

test: ## Unit tests: Vitest and go test with the race detector
	pnpm --filter web test
	cd $(TRACKER) && go test -race ./...

test-db: ## SQL tests on a throwaway database: migrate twice, seed, supabase/tests
	$(COMPOSE) run --rm migrate sh infra/db/test.sh

test-api: ## API integration tests (Vitest) on a throwaway database; needs psql and make up or make dev
	pnpm --filter web test:db

# The eval prefers its own key (GEMINI_API_KEY_PLUS), so test runs never use up the quota of the app's key.
eval: export GEMINI_API_KEY := $(or $(shell sed -n 's/^GEMINI_API_KEY_PLUS=//p' .env 2>/dev/null),$(shell sed -n 's/^GEMINI_API_KEY=//p' .env 2>/dev/null))
eval: export GEMINI_MODEL ?= $(shell sed -n 's/^GEMINI_MODEL=//p' .env 2>/dev/null)
eval: ## Agent eval with the real Gemini on a throwaway database (smoke set; EVAL=all for every scenario)
	pnpm --filter web test:eval; status=$$?; cat apps/web/eval/last-report.md 2>/dev/null; exit $$status

e2e: ## Browser tests (Playwright, installed Chrome) on a throwaway database; needs make up or make dev
	pnpm --filter web build
	pnpm --filter web test:e2e

lint: ## Prettier check, ESLint, TypeScript, gofmt, go vet
	pnpm format:check
	pnpm --filter web lint
	pnpm --filter web typecheck
	@test -z "$$(gofmt -l $(TRACKER))" || { gofmt -l $(TRACKER); echo "run make fmt"; exit 1; }
	cd $(TRACKER) && go vet ./...

fmt: ## Rewrite files with Prettier and gofmt
	pnpm format
	gofmt -w $(TRACKER)

up: ## Build images and start the whole stack
	$(COMPOSE) up -d --build
	@echo "web http://localhost:3000  grafana http://localhost:3001  prometheus http://localhost:9090"

down: ## Stop the stack (data volume kept; add -v by hand to wipe it)
	$(COMPOSE) down

migrate: ## Apply pending SQL migrations from supabase/migrations
	$(COMPOSE) run --rm migrate

seed: ## Load demo data into an empty, migrated database
	$(COMPOSE) run --rm migrate sh -c 'psql -d "$$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f supabase/seed.sql'

db-reset: ## Delete all local data, then migrate and seed (asks first)
	@printf 'This deletes all local DOCK/OPS data. Type yes to continue: '; read answer; [ "$$answer" = yes ]
	$(COMPOSE) down -v
	$(COMPOSE) run --rm migrate
	$(MAKE) seed
	$(COMPOSE) up -d --build

k8s-up: ## Local Kubernetes on kind: build and load images, deploy, wait (web http://localhost:8000)
	kind get clusters 2>/dev/null | grep -qx dockops || kind create cluster --config infra/k8s/kind.yaml
	docker build -q -t dockops/web:dev -f apps/web/Dockerfile .
	docker build -q -t dockops/tracker:dev $(TRACKER)
	docker build -q -t dockops/migrate:dev -f infra/db/Dockerfile .
	kind load docker-image --name dockops dockops/web:dev dockops/tracker:dev dockops/migrate:dev
	kubectl --context kind-dockops apply -f infra/k8s/base/namespace.yaml
	sh infra/k8s/secret.sh
	@# A Job's pod template is immutable: replace the Job, migrate.sh skips what is already applied.
	$(KUBECTL) delete job migrate --ignore-not-found
	kubectl --context kind-dockops apply -k infra/k8s/overlays/kind
	$(KUBECTL) wait --for=condition=complete job/migrate --timeout=300s
	@# Every build reuses the :dev tag, so restart to run the images just loaded.
	$(KUBECTL) rollout restart deploy/web deploy/tracker
	$(KUBECTL) rollout status deploy/web --timeout=300s
	$(KUBECTL) rollout status deploy/tracker --timeout=120s
	@echo "web http://localhost:8000"

k8s-smoke: ## Check the kind deployment, including a web pod replaced without failed requests
	sh infra/k8s/smoke.sh

k8s-down: ## Remove the kind cluster and everything in it
	kind delete cluster --name dockops

load: ## Load test with k6 against kind (writes on); BASE_URL=http://localhost:3000 for compose, reads only
	k6 run load/k6/warehouse.js
