import { DatabaseError } from "pg";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, parseId, readJson, route } from "./http";

const schema = z.strictObject({ to: z.string() });
const req = (headers: Record<string, string>, body = '{"to":"listed"}') =>
  new Request("http://localhost:3000/api/v1/x", {
    method: "POST",
    headers,
    body,
  });
const json = { "content-type": "application/json" };

async function statusOf(promise: Promise<unknown>) {
  try {
    await promise;
    return 200;
  } catch (err) {
    return err instanceof ApiError ? err.status : -1;
  }
}

describe("readJson: the CSRF guard every write passes", () => {
  it("accepts JSON from our own origin and from non-browser clients (no Origin)", async () => {
    expect(
      await readJson(req({ ...json, origin: "http://localhost:3000" }), schema),
    ).toEqual({ to: "listed" });
    expect(await readJson(req(json), schema)).toEqual({ to: "listed" });
  });

  it("rejects another site's origin with 403, including DNS rebinding and sandboxed frames", async () => {
    expect(
      await statusOf(
        readJson(req({ ...json, origin: "https://evil.example" }), schema),
      ),
    ).toBe(403);
    expect(
      await statusOf(
        readJson(
          req({ ...json, origin: "http://rebind.evil.example:3000" }),
          schema,
        ),
      ),
    ).toBe(403);
    expect(
      await statusOf(readJson(req({ ...json, origin: "null" }), schema)),
    ).toBe(403);
  });

  it("rejects bodies a cross-site form could send without a preflight with 415", async () => {
    for (const type of [
      "text/plain",
      "application/x-www-form-urlencoded",
      "multipart/form-data",
    ]) {
      expect(
        await statusOf(readJson(req({ "content-type": type }), schema)),
        type,
      ).toBe(415);
    }
    expect(await statusOf(readJson(req({}), schema))).toBe(415);
  });

  it("allows a charset parameter", async () => {
    expect(
      await statusOf(
        readJson(
          req({ "content-type": "application/json; charset=utf-8" }),
          schema,
        ),
      ),
    ).toBe(200);
  });

  it("400 for malformed JSON, 422 with the failing path for a wrong shape", async () => {
    expect(await statusOf(readJson(req(json, "{not json"), schema))).toBe(400);
    const err = await readJson(
      req(json, '{"to":"listed","status":"sold"}'),
      schema,
    ).catch((e) => e);
    expect(err.status).toBe(422);
    expect(err.extra.errors[0].message).toMatch(/status/);
  });

  it("honours ALLOWED_ORIGINS", async () => {
    vi.stubEnv("ALLOWED_ORIGINS", "https://dock.example");
    expect(
      await statusOf(
        readJson(req({ ...json, origin: "https://dock.example" }), schema),
      ),
    ).toBe(200);
    expect(
      await statusOf(
        readJson(req({ ...json, origin: "http://localhost:3000" }), schema),
      ),
    ).toBe(403);
    vi.unstubAllEnvs();
  });
});

describe("route: error mapping", () => {
  const call = (err: unknown) =>
    route(async () => Promise.reject(err))(new Request("http://x/"), {});

  it("turns ApiError into problem+json", async () => {
    const res = await call(new ApiError(404, "Order not found"));
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toEqual({
      type: "about:blank",
      title: "Order not found",
      status: 404,
    });
  });

  it("maps trigger and unique violations to 409", async () => {
    for (const code of ["23514", "23505"]) {
      const err = Object.assign(
        new DatabaseError("illegal transition", 0, "error"),
        { code },
      );
      expect((await call(err)).status).toBe(409);
    }
  });

  it("hides internals of unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call(
      new Error("password authentication failed for user dockops"),
    );
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/password/);
    vi.restoreAllMocks();
  });
});

describe("parseId", () => {
  it("accepts positive integers and 404s anything else", () => {
    expect(parseId("10001", "Order")).toBe(10001);
    for (const bad of [
      "0",
      "-1",
      "1.5",
      "1e3",
      "0x10",
      "abc",
      "",
      "12345678901234567",
    ]) {
      expect(() => parseId(bad, "Order"), bad).toThrow(ApiError);
    }
  });
});
