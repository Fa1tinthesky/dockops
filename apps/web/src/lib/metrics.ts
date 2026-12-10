import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  register,
  type Metric,
} from "prom-client";

// Next dev re-evaluates modules on reload; registering a metric twice throws, so reuse what is registered.
const g = globalThis as { dockopsMetrics?: true };
if (!g.dockopsMetrics) {
  collectDefaultMetrics();
  g.dockopsMetrics = true;
}
const once = <M extends Metric>(name: string, make: () => M): M =>
  (register.getSingleMetric(name) as M | undefined) ?? make();

/** API traffic by route template, so rate, errors and p95 come from one series (and step 10's load test). */
export const httpDuration = once(
  "http_request_duration_seconds",
  () =>
    new Histogram({
      name: "http_request_duration_seconds",
      help: "API request duration, by method, route template and status.",
      labelNames: ["method", "route", "status"],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    }),
);

/** Every API route, with its dynamic segment as :id. metrics.test.ts checks it against app/api. */
export const ROUTES = [
  "/api/v1/agent/messages",
  "/api/v1/isbn/:id",
  "/api/v1/items",
  "/api/v1/items/:id",
  "/api/v1/items/:id/withdraw",
  "/api/v1/openapi.json",
  "/api/v1/orders",
  "/api/v1/orders/:id",
  "/api/v1/orders/:id/label.pdf",
  "/api/v1/orders/:id/shipment",
  "/api/v1/orders/:id/transitions",
  "/api/v1/pick-list",
  "/api/v1/proposals",
  "/api/v1/proposals/:id/approve",
  "/api/v1/proposals/:id/reject",
  "/api/v1/shipments/in-flight",
  "/api/v1/tracking-events",
];

/**
 * /api/v1/orders/10012/transitions -> /api/v1/orders/:id/transitions: one series per route, not per order.
 * Anything else is "other", so a client inventing paths cannot create series without limit.
 */
export function routeLabel(path: string): string {
  const template = path.replace(
    /^(\/api\/v1\/(?:isbn|items|orders|proposals))\/[^/]+/,
    "$1/:id",
  );
  return ROUTES.includes(template) ? template : "other";
}

export const lookups = once(
  "dockops_isbn_lookups_total",
  () =>
    new Counter({
      name: "dockops_isbn_lookups_total",
      help: "Open Library ISBN lookups, by result (found, not_found, unavailable).",
      labelNames: ["result"],
    }),
);

export const lookupDuration = once(
  "dockops_isbn_lookup_duration_seconds",
  () =>
    new Histogram({
      name: "dockops_isbn_lookup_duration_seconds",
      help: "How long Open Library took to answer an ISBN lookup.",
      buckets: [0.1, 0.25, 0.5, 1, 2, 4, 8],
    }),
);

export const agentQuestions = once(
  "dockops_agent_questions_total",
  () =>
    new Counter({
      name: "dockops_agent_questions_total",
      help: "Questions to the ops agent, by result (answered, error).",
      labelNames: ["result"],
    }),
);

export const agentToolCalls = once(
  "dockops_agent_tool_calls_total",
  () =>
    new Counter({
      name: "dockops_agent_tool_calls_total",
      help: "Tool calls the agent made, by tool and whether they succeeded.",
      labelNames: ["tool", "ok"],
    }),
);

export const geminiRequests = once(
  "dockops_gemini_requests_total",
  () =>
    new Counter({
      name: "dockops_gemini_requests_total",
      help: "Requests to Gemini, by result (ok, rate_limited, quota_exhausted, overloaded, error).",
      labelNames: ["result"],
    }),
);

export const proposals = once(
  "dockops_agent_proposals_total",
  () =>
    new Counter({
      name: "dockops_agent_proposals_total",
      help: "Agent proposals, by action and what happened (proposed, approved, rejected).",
      labelNames: ["action", "decision"],
    }),
);

export { register };
