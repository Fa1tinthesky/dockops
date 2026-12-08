import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("GET /readyz", () => {
  it("is ready when the database answers", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("is unavailable when it does not", async () => {
    const g = globalThis as { dockopsPool?: { end(): Promise<void> } };
    await g.dockopsPool?.end();
    g.dockopsPool = undefined;
    vi.stubEnv("DATABASE_URL", "postgres://nobody:wrong@127.0.0.1:1/none");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(503);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
});
