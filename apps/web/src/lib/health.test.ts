import { afterEach, describe, expect, it, vi } from "vitest";
import { getServices } from "./health";

const tracker = async () =>
  (await getServices()).find((s) => s.name === "tracker")?.online;

describe("getServices", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports the tracker online when /healthz answers 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}")),
    );
    expect(await tracker()).toBe(true);
  });

  it("reports it offline on a non-2xx answer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    );
    expect(await tracker()).toBe(false);
  });

  it("reports it offline when the request fails or times out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    expect(await tracker()).toBe(false);
  });
});
