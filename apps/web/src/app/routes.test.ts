import { describe, expect, it } from "vitest";
import { GET as healthz } from "./healthz/route";
import { GET as metrics } from "./metrics/route";

describe("ops endpoints", () => {
  it("healthz answers ok", async () => {
    const res = healthz();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("metrics serves Prometheus text with default process metrics", async () => {
    const res = await metrics();
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    expect(await res.text()).toContain("process_cpu_user_seconds_total");
  });
});
