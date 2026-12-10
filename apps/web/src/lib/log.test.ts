import { DatabaseError } from "pg";
import { describe, expect, it } from "vitest";
import { safeErr } from "./log";

describe("safeErr", () => {
  it("drops the Postgres fields that can hold row values", () => {
    const err = new DatabaseError("violates check constraint", 0, "error");
    err.code = "23514";
    err.detail = "Failing row contains (10012, Jana Nováková, Vinohradská 12)";
    err.where = "SQL statement";
    const out = safeErr(err) as Record<string, unknown>;
    expect(out).toMatchObject({
      type: "DatabaseError",
      code: "23514",
      message: "violates check constraint",
    });
    expect(JSON.stringify(out)).not.toContain("Nováková");
    expect(out).not.toHaveProperty("where");
  });
});
