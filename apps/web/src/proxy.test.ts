import { describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const withHost = (host?: string) =>
  new Request("http://localhost:3000/api/v1/orders", {
    headers: host ? { host } : {},
  });

describe("proxy: DNS rebinding guard", () => {
  it("lets requests addressed to the console through", () => {
    expect(proxy(withHost("localhost:3000"))).toBeUndefined();
    expect(proxy(withHost("127.0.0.1:3000"))).toBeUndefined();
    expect(proxy(withHost("LOCALHOST:3000"))).toBeUndefined();
  });

  it("refuses a rebound domain, a wrong port and a missing Host with 421", () => {
    for (const host of [
      "rebind.evil.example:3000",
      "localhost:4000",
      undefined,
    ]) {
      expect(proxy(withHost(host))?.status, String(host)).toBe(421);
    }
  });

  it("follows ALLOWED_ORIGINS", () => {
    vi.stubEnv("ALLOWED_ORIGINS", "https://dock.example");
    expect(proxy(withHost("dock.example"))).toBeUndefined();
    expect(proxy(withHost("localhost:3000"))?.status).toBe(421);
    vi.unstubAllEnvs();
  });
});
