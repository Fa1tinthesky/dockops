import { describe, expect, it } from "vitest";
import { get, params, post } from "@/../test/http";
import { decide, logToolCall, propose } from "@/lib/audit";
import { db } from "@/lib/db";
import { transitionOrder } from "@/lib/orders";
import { POST as approve } from "./[id]/approve/route";
import { POST as reject } from "./[id]/reject/route";
import { GET as list } from "./route";

/** A new order with one copy, walked to the given status (received, listed or reserved). */
async function orderAt(status: "received" | "listed" | "reserved") {
  const { rows } = await db().query<{ id: number }>(
    `select id from items where status = 'in_stock'
       and not exists (select 1 from order_items where item_id = items.id)
     order by id limit 1`,
  );
  const order = await db().query<{ id: number }>(
    `insert into orders (customer_name, address) values ('Test Customer', $1) returning id`,
    [
      {
        street: "Lipová 1",
        city: "Brno",
        postal_code: "602 00",
        country: "CZ",
      },
    ],
  );
  const id = order.rows[0].id;
  await db().query(
    "insert into order_items (order_id, item_id) values ($1, $2)",
    [id, rows[0].id],
  );
  for (const to of ["listed", "reserved"] as const) {
    if (status === "received" || (status === "listed" && to === "reserved"))
      break;
    await transitionOrder(id, to);
  }
  return id;
}

const statusOf = async (id: number) =>
  (
    await db().query<{ status: string }>(
      "select status from orders where id = $1",
      [id],
    )
  ).rows[0].status;

const decideVia = (
  route: typeof approve | typeof reject,
  id: number,
  origin?: string,
) =>
  route(
    post(`/api/v1/proposals/${id}/x`, {}, origin ? { origin } : {}),
    params({ id: String(id) }),
  );

describe("agent proposals", () => {
  it("changes nothing until approved, then runs the step and closes the proposal", async () => {
    const orderId = await orderAt("reserved");
    const p = await propose(
      "exception",
      orderId,
      "parcel lost in the warehouse",
    );
    expect(p).toMatchObject({
      action: "exception",
      order_id: orderId,
      to: "exception",
      status: "proposed",
      order_status: "reserved",
    });
    expect(await statusOf(orderId)).toBe("reserved");

    const open = await (await list(get("/api/v1/proposals"), {})).json();
    expect(open.map((x: { id: number }) => x.id)).toContain(p.id);

    const res = await decideVia(approve, p.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: "executed",
      order_status: "exception",
    });
    expect(await statusOf(orderId)).toBe("exception");
    expect((await decideVia(approve, p.id)).status).toBe(409); // already decided
  });

  it("refuses a proposal that makes no sense now, and a second open one for the same order", async () => {
    const orderId = await orderAt("listed");
    await expect(propose("requeue", orderId, "x")).rejects.toMatchObject({
      status: 409,
    });
    await expect(propose("exception", 99_999_999, "x")).rejects.toMatchObject({
      status: 404,
    });
    await propose("exception", orderId, "first");
    await expect(propose("exception", orderId, "again")).rejects.toMatchObject({
      status: 409,
      title: "Already proposed",
    });
  });

  it("requeues to where the order failed; a rejection leaves the order alone", async () => {
    const orderId = await orderAt("listed");
    await transitionOrder(orderId, "exception");
    const p = await propose("requeue", orderId, "customer confirmed address");
    expect(p.to).toBe("listed");

    const res = await decideVia(reject, p.id);
    expect(await res.json()).toMatchObject({ status: "rejected" });
    expect(await statusOf(orderId)).toBe("exception");
  });

  it("keeps the proposal open when the order moved before approval", async () => {
    const orderId = await orderAt("reserved");
    const p = await propose("exception", orderId, "stuck");
    await transitionOrder(orderId, "exception"); // a person got there first
    const res = await decideVia(approve, p.id);
    expect(res.status).toBe(409);
    const again = await db().query(
      "select status from agent_audit where id = $1",
      [p.id],
    );
    expect(again.rows[0].status).toBe("proposed");
  });

  it("lets only one of two supervisors approving at once go through", async () => {
    const orderId = await orderAt("reserved");
    const p = await propose("exception", orderId, "stuck");
    const results = await Promise.allSettled([
      decide(p.id, "approve"),
      decide(p.id, "approve"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });

  it("refuses a forged cross-site decision and unknown proposals", async () => {
    const orderId = await orderAt("reserved");
    const p = await propose("exception", orderId, "stuck");
    expect(
      (await decideVia(approve, p.id, "https://evil.example")).status,
    ).toBe(403);
    expect(await statusOf(orderId)).toBe("reserved");
    expect((await decideVia(approve, 99_999_999)).status).toBe(404);
  });

  it("logs read-tool calls as executed, arrays included", async () => {
    await logToolCall("stuck_parcels", { hours: 48 }, [{ order_id: 1 }]);
    const { rows } = await db().query(
      "select status, output from agent_audit where tool = 'stuck_parcels' order by id desc limit 1",
    );
    expect(rows[0]).toEqual({ status: "executed", output: [{ order_id: 1 }] });
  });
});
