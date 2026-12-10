// Load test: one warehouse shift against the API. Mostly reads (the boards the screens poll), plus
// intake-to-packed writes: a new book, an order for it, four state steps.
//   make load                                  kind deployment, writes on (its database is disposable)
//   BASE_URL=http://localhost:3000 make load   compose, reads only unless WRITES=1 (keeps your demo data clean)
// Left out on purpose: the agent (each question spends Gemini quota) and ISBN lookups (they would load
// Open Library, not us).
import http from "k6/http";
import { check, fail, sleep } from "k6";

const DEFAULT_URL = "http://localhost:8000";
const BASE = __ENV.BASE_URL || DEFAULT_URL;
const WRITES = (__ENV.WRITES || (BASE === DEFAULT_URL ? "1" : "0")) === "1";
const JSON_HEADERS = { headers: { "Content-Type": "application/json" } };

export const options = {
  scenarios: {
    shift: {
      executor: "ramping-vus",
      stages: [
        { duration: "30s", target: 20 },
        { duration: "1m", target: 20 },
        { duration: "15s", target: 0 },
      ],
    },
  },
  // The run fails if either is missed: these are the numbers the README publishes.
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<300"],
  },
};

const get = (path, name) => {
  const res = http.get(`${BASE}${path}`, { tags: { name } });
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
  return res;
};

const post = (path, body, name) => {
  const res = http.post(`${BASE}${path}`, JSON.stringify(body), {
    ...JSON_HEADERS,
    tags: { name },
  });
  if (
    !check(res, { [`${name} 2xx`]: (r) => r.status >= 200 && r.status < 300 })
  )
    fail(`${name}: ${res.status} ${res.body}`); // ends this iteration; later steps need the id
  return res.json();
};

function browse() {
  const board = get("/api/v1/orders?limit=50", "GET /orders");
  const orders = board.json("data") || [];
  if (orders.length) {
    const pick = orders[Math.floor(Math.random() * orders.length)];
    get(`/api/v1/orders/${pick.id}`, "GET /orders/:id");
  }
  get("/api/v1/orders?status=packed", "GET /orders?status");
  get("/api/v1/pick-list", "GET /pick-list");
  get("/api/v1/proposals", "GET /proposals");
  get("/api/v1/items?limit=50", "GET /items");
}

function intakeToPacked() {
  const item = post(
    "/api/v1/items",
    {
      isbn: null,
      title: `Load test ${__VU}-${__ITER}`,
      condition: 3,
      shelf: "Z-99-1",
      price_cents: 9900,
    },
    "POST /items",
  );
  const order = post(
    "/api/v1/orders",
    {
      customer_name: "Load test",
      address: {
        street: "Testovací 1",
        city: "Praha",
        postal_code: "110 00",
        country: "CZ",
      },
      item_ids: [item.id],
    },
    "POST /orders",
  );
  for (const to of ["listed", "reserved", "picked", "packed"])
    post(
      `/api/v1/orders/${order.id}/transitions`,
      { to },
      "POST /orders/:id/transitions",
    );
}

export default function () {
  if (WRITES && Math.random() < 0.2) intakeToPacked();
  else browse();
  sleep(0.3); // an operator glances at the screen between actions
}

// Short report on stdout plus the full data in a file, for the README numbers.
export function handleSummary(data) {
  const m = data.metrics;
  const ms = (v) => `${Math.round(v)} ms`;
  const lines = [
    `target ${BASE}, writes ${WRITES ? "on" : "off"}`,
    `requests ${m.http_reqs.values.count}, ${m.http_reqs.values.rate.toFixed(1)}/s`,
    `latency p50 ${ms(m.http_req_duration.values.med)}, p95 ${ms(m.http_req_duration.values["p(95)"])}, max ${ms(m.http_req_duration.values.max)}`,
    `failed ${(m.http_req_failed.values.rate * 100).toFixed(2)}%`,
    `thresholds ${Object.values(m).every((x) => !x.thresholds || Object.values(x.thresholds).every((t) => t.ok)) ? "passed" : "FAILED"}`,
  ];
  return {
    stdout: lines.join("\n") + "\n",
    "load/k6/last-summary.json": JSON.stringify(data, null, 2),
  };
}
