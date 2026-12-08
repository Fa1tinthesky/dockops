import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ORDER_STATUSES, TRANSITIONS } from "./order-state";

// The state machine lives twice: here in TS and in Postgres. These fail if someone changes only one.
describe("order state machine matches Postgres", () => {
  it("has the same statuses as the order_status enum, in the same order", async () => {
    const { rows } = await db().query<{ s: string }>(
      "select unnest(enum_range(null::order_status))::text as s",
    );
    expect(rows.map((r) => r.s)).toEqual([...ORDER_STATUSES]);
  });

  it("has the same transitions as order_transitions", async () => {
    const { rows } = await db().query<{
      from_status: string;
      to_status: string;
    }>("select from_status::text, to_status::text from order_transitions");
    const key = ([from, to]: readonly [string, string]) => `${from}->${to}`;
    expect(rows.map((r) => key([r.from_status, r.to_status])).sort()).toEqual(
      TRANSITIONS.map(key).sort(),
    );
  });
});
