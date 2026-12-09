import { describe, expect, it } from "vitest";
import { sign, verify } from "./signature";

const secret = "test-secret";
const body = '{"code":"delivered"}';
const t = 1_800_000_000;

describe("webhook signatures", () => {
  it("matches the vector services/tracker signs with", () => {
    // The same vector is in services/tracker/cmd/tracker/webhook_test.go: both sides must agree byte for byte.
    expect(sign(secret, body, t)).toBe(
      "t=1800000000,v1=50a68a4bf3a5179ee73cb597f4ef138bc0a50363721c1068bcd71a50704c4580",
    );
  });

  it("accepts its own signature within the window", () => {
    expect(verify(secret, sign(secret, body, t), body, t + 299)).toBe(true);
  });

  it("refuses a changed body, another secret, an old timestamp or junk", () => {
    const header = sign(secret, body, t);
    expect(verify(secret, header, body + " ", t)).toBe(false);
    expect(verify("other", header, body, t)).toBe(false);
    expect(verify(secret, header, body, t + 301)).toBe(false);
    expect(verify(secret, null, body, t)).toBe(false);
    expect(verify(secret, "t=1,v1=zz", body, t)).toBe(false);
  });
});
