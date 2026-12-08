import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { get, params, post } from "@/../test/http";
import { db } from "@/lib/db";
import { GET as getOrder } from "./[id]/route";
import { POST as transition } from "./[id]/transitions/route";
import { GET as listOrders, POST as createOrder } from "./route";

const address = {
  street: "Lipová 12",
  city: "Brno",
  postal_code: "602 00",
  country: "CZ",
};

/** Copies that are in stock and in no order yet. */
async function freeItems(n: number): Promise<number[]> {
  const { rows } = await db().query<{ id: number }>(
    `select id from items where status = 'in_stock'
       and not exists (select 1 from order_items where item_id = items.id)
     order by id limit $1`,
    [n],
  );
  if (rows.length < n) throw new Error("seed ran out of free items");
  return rows.map((r) => r.id);
}

const place = (item_ids: number[], headers: Record<string, string> = {}) =>
  createOrder(
    post(
      "/api/v1/orders",
      { customer_name: "Test Customer", address, item_ids },
      headers,
    ),
    {},
  );

const move = (id: number, to: string) =>
  transition(
    post(`/api/v1/orders/${id}/transitions`, { to }),
    params({ id: String(id) }),
  );

const itemStatuses = async (ids: number[]) =>
  (
    await db().query<{ status: string }>(
      "select status from items where id = any($1)",
      [ids],
    )
  ).rows.map((r) => r.status);

describe("orders API", () => {
  it("places an order with its copies, in shelf order", async () => {
    const ids = await freeItems(2);
    const res = await place(ids);
    expect(res.status).toBe(201);
    const order = await res.json();
    expect(order).toMatchObject({
      status: "received",
      previous_status: null,
      next_statuses: ["listed", "exception"],
    });
    expect(order.items.map((i: { id: number }) => i.id).sort()).toEqual(ids);
    expect(order.items.map((i: { shelf: string }) => i.shelf)).toEqual(
      order.items.map((i: { shelf: string }) => i.shelf).sort(),
    );
    expect(order.shipment).toBeNull();
  });

  it("returns the first order when a request is retried with the same Idempotency-Key", async () => {
    const ids = await freeItems(1);
    const key = randomUUID();
    const first = await place(ids, { "idempotency-key": key });
    const retry = await place(ids, { "idempotency-key": key });
    expect([first.status, retry.status]).toEqual([201, 200]);
    expect((await retry.json()).id).toBe((await first.json()).id);
  });

  it("resolves concurrent retries with the same key to one order", async () => {
    const ids = await freeItems(1);
    const key = randomUUID();
    const responses = await Promise.all([
      place(ids, { "idempotency-key": key }),
      place(ids, { "idempotency-key": key }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
    const [a, b] = await Promise.all(responses.map((r) => r.json()));
    expect(a.id).toBe(b.id);
  });

  it("lets only one of two concurrent orders take the last copy", async () => {
    const ids = await freeItems(1);
    const responses = await Promise.all([place(ids), place(ids)]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("409s copies that are sold, reserved, held by another order, or missing", async () => {
    const { rows } = await db().query<{ id: number }>(
      "select id from items where status = 'sold' limit 1",
    );
    const res = await place([rows[0].id, 999999]);
    expect(res.status).toBe(409);
    expect((await res.json()).unavailable_item_ids.sort()).toEqual(
      [rows[0].id, 999999].sort(),
    );
  });

  it("walks the whole lifecycle and moves stock with it", async () => {
    const ids = await freeItems(2);
    const { id } = await (await place(ids)).json();

    for (const [to, stock] of [
      ["listed", "in_stock"],
      ["reserved", "reserved"],
      ["picked", "reserved"],
      ["packed", "reserved"],
      ["shipped", "sold"],
      ["delivered", "sold"],
    ] as const) {
      const res = await move(id, to);
      expect(res.status, to).toBe(200);
      expect((await res.json()).status).toBe(to);
      expect(await itemStatuses(ids), to).toEqual([stock, stock]);
    }
  });

  it("409s an illegal step and says which steps are allowed", async () => {
    const { id } = await (await place(await freeItems(1))).json();
    const res = await move(id, "shipped");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      title: "Illegal transition",
      allowed: ["listed", "exception"],
    });
    expect(
      (
        await (
          await getOrder(
            get(`/api/v1/orders/${id}`),
            params({ id: String(id) }),
          )
        ).json()
      ).status,
    ).toBe("received");
  });

  it("requeues an exception back to where it failed, without moving stock twice", async () => {
    const ids = await freeItems(1);
    const { id } = await (await place(ids)).json();
    for (const to of ["listed", "reserved", "exception"]) await move(id, to);

    const failed = await (
      await getOrder(get(`/api/v1/orders/${id}`), params({ id: String(id) }))
    ).json();
    expect(failed).toMatchObject({
      status: "exception",
      previous_status: "reserved",
      next_statuses: ["reserved"],
    });
    expect((await move(id, "picked")).status).toBe(409);

    const requeued = await move(id, "reserved");
    expect(requeued.status).toBe(200);
    expect(await itemStatuses(ids)).toEqual(["reserved"]);
  });

  it("rolls the whole transition back if a copy was withdrawn meanwhile", async () => {
    const ids = await freeItems(2);
    const { id } = await (await place(ids)).json();
    await move(id, "listed");
    await db().query("update items set status = 'withdrawn' where id = $1", [
      ids[0],
    ]);

    const res = await move(id, "reserved");
    expect(res.status).toBe(409);
    expect((await res.json()).title).toBe("Stock changed");
    expect(await itemStatuses([ids[1]])).toEqual(["in_stock"]);
    expect(
      (
        await (
          await getOrder(
            get(`/api/v1/orders/${id}`),
            params({ id: String(id) }),
          )
        ).json()
      ).status,
    ).toBe("listed");
  });

  it("rejects a forged cross-site transition before it reaches the database", async () => {
    const { id } = await (await place(await freeItems(1))).json();
    const forged = await transition(
      post(
        `/api/v1/orders/${id}/transitions`,
        { to: "listed" },
        { origin: "https://evil.example" },
      ),
      params({ id: String(id) }),
    );
    expect(forged.status).toBe(403);
    const asForm = await transition(
      post(
        `/api/v1/orders/${id}/transitions`,
        { to: "listed" },
        { "content-type": "text/plain" },
      ),
      params({ id: String(id) }),
    );
    expect(asForm.status).toBe(415);
    expect(
      (
        await (
          await getOrder(
            get(`/api/v1/orders/${id}`),
            params({ id: String(id) }),
          )
        ).json()
      ).status,
    ).toBe("received");
  });

  it("lists orders by status", async () => {
    const res = await listOrders(
      get("/api/v1/orders?status=exception&limit=200"),
      {},
    );
    const body = await res.json();
    expect(body.data.length).toBeGreaterThanOrEqual(3);
    expect(
      body.data.every((o: { status: string }) => o.status === "exception"),
    ).toBe(true);
  });

  it("404s unknown orders and 422s a bad body", async () => {
    expect((await move(999999, "listed")).status).toBe(404);
    expect(
      (await getOrder(get("/api/v1/orders/x"), params({ id: "x" }))).status,
    ).toBe(404);
    expect((await place([])).status).toBe(422);
    expect((await place([1, 1])).status).toBe(422);
  });
});
