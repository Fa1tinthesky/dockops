import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { runTool } from "./tools";

const auditRows = async (tool: string) =>
  (
    await db().query<{ status: string }>(
      "select status from agent_audit where tool = $1",
      [tool],
    )
  ).rows;

describe("agent tools", () => {
  it("finds the seed's three stuck parcels, with the evidence the agent needs, and logs the look", async () => {
    const { output } = await runTool("stuck_parcels", { hours: 48 });
    const stuck = (
      output as { problem: string; hours_since: number; last_code: string }[]
    ).filter((p) => p.problem === "no_scan");
    expect(stuck.length).toBeGreaterThanOrEqual(3); // other test files may add failed deliveries, never fresh ones
    for (const p of stuck) {
      expect(p.hours_since).toBeGreaterThanOrEqual(48);
      expect(p.last_code).not.toBe("delivered"); // other test files scan parcels too, so not always the seed's in_transit
    }
    expect(output).not.toContainEqual(
      expect.objectContaining({ street: expect.anything() }),
    );
    expect((await auditRows("stuck_parcels")).at(-1)?.status).toBe("executed");
  });

  it("shows an order with its scans but no street address", async () => {
    const { rows } = await db().query<{ order_id: number }>(
      "select order_id from shipments limit 1",
    );
    const { output } = await runTool("get_order", {
      order_id: rows[0].order_id,
    });
    const order = output as { parcel: { scans: unknown[] }; city: string };
    expect(order.parcel.scans.length).toBeGreaterThan(0);
    expect(order.city).toBeTruthy();
    expect(JSON.stringify(order)).not.toMatch(/street/);
  });

  it("proposes without changing the order", async () => {
    const { rows } = await db().query<{ id: number; status: string }>(
      `select id, status from orders o where status = 'shipped'
         and not exists (select 1 from agent_audit a where a.status = 'proposed' and (a.input ->> 'order_id')::bigint = o.id)
       limit 1`,
    );
    const { proposal } = await runTool("propose_exception", {
      order_id: rows[0].id,
      reason: "no carrier scan for 6 days",
    });
    expect(proposal).toMatchObject({
      status: "proposed",
      order_status: "shipped",
    });
    const after = await db().query("select status from orders where id = $1", [
      rows[0].id,
    ]);
    expect(after.rows[0].status).toBe("shipped");
  });

  it("lists orders by status with their parcel's last scan", async () => {
    const { output, summary } = await runTool("find_orders", {
      status: "delivered",
      limit: 5,
    });
    expect(summary).toMatch(/delivered orders/);
    expect(
      (output as { parcel: { last_scan: { code: string } } }[])[0].parcel
        .last_scan.code,
    ).toBe("delivered");
  });
});
