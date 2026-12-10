import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { proposals, register, ROUTES, routeLabel } from "./metrics";

describe("routeLabel", () => {
  it("turns IDs, ISBNs and order numbers into :id, so each route is one series", () => {
    expect(routeLabel("/api/v1/orders/10012/transitions")).toBe(
      "/api/v1/orders/:id/transitions",
    );
    expect(routeLabel("/api/v1/isbn/978-0-14-044913-6")).toBe(
      "/api/v1/isbn/:id",
    );
    expect(routeLabel("/api/v1/isbn/not-an-isbn")).toBe("/api/v1/isbn/:id");
    expect(routeLabel("/api/v1/orders/10012/label.pdf")).toBe(
      "/api/v1/orders/:id/label.pdf",
    );
    expect(routeLabel("/api/v1/pick-list")).toBe("/api/v1/pick-list");
  });

  it("sends paths that are no route to one label", () => {
    expect(routeLabel("/api/v1/orders/1/nope")).toBe("other");
    expect(routeLabel("/api/v1/random-123")).toBe("other");
  });

  it("knows every route in app/api", () => {
    const dir = new URL("../app/", import.meta.url);
    const found = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.startsWith("api") && f.endsWith("route.ts"))
      .map(
        (f) => "/" + f.replace(/\/route\.ts$/, "").replace(/\[\w+\]/g, ":id"),
      )
      .sort();
    expect(found).toEqual([...ROUTES].sort());
  });
});

describe("registry", () => {
  it("serves the app's own series next to the process metrics", async () => {
    proposals.inc({ action: "exception", decision: "approved" });
    const text = await register.metrics();
    expect(text).toContain(
      'dockops_agent_proposals_total{action="exception",decision="approved"} 1',
    );
    expect(text).toContain("# TYPE http_request_duration_seconds histogram");
    expect(text).toContain("process_cpu_user_seconds_total");
  });
});
