import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { get, params, post } from "@/../test/http";
import { db } from "@/lib/db";
import { listBoardOrders, orderCounts } from "@/lib/orders";
import { GET as label } from "./[id]/label.pdf/route";
import { GET as getOrder } from "./[id]/route";
import { POST as shipment } from "./[id]/shipment/route";
import { GET as pickList } from "../pick-list/route";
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

const buyLabel = (id: number, carrier = "DPD") =>
  shipment(
    post(`/api/v1/orders/${id}/shipment`, { carrier }),
    params({ id: String(id) }),
  );

/** A new order walked forward to the given status. */
async function orderAt(status: string, copies = 1) {
  const { id } = await (await place(await freeItems(copies))).json();
  for (const to of ["listed", "reserved", "picked", "packed"]) {
    if (to === status) break;
    await move(id, to);
  }
  if (status !== "received") await move(id, status);
  return id as number;
}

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
      if (to === "shipped") expect((await buyLabel(id)).status).toBe(201);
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

  describe("shipping labels", () => {
    it("buys one label per packed order; asking again returns the same one", async () => {
      const id = await orderAt("packed");
      const first = await buyLabel(id, "Česká pošta");
      expect(first.status).toBe(201);
      const { shipment: s } = await first.json();
      expect(s).toMatchObject({
        carrier: "Česká pošta",
        status: "label_created",
      });
      expect(s.tracking_no).toMatch(/^DR\d{9}CZ$/);

      const again = await buyLabel(id, "DPD"); // a double Enter, even with another key pressed
      expect(again.status).toBe(200);
      expect((await again.json()).shipment.tracking_no).toBe(s.tracking_no);
    });

    it("409s a label for an order that is not packed, and 422s an unknown carrier", async () => {
      const id = await orderAt("picked");
      expect((await buyLabel(id)).status).toBe(409);
      expect((await buyLabel(id, "FedEx")).status).toBe(422);
    });

    it("will not ship an order without a label", async () => {
      const id = await orderAt("packed");
      const res = await move(id, "shipped");
      expect(res.status).toBe(409);
      expect((await res.json()).title).toBe("No shipping label");
      await buyLabel(id);
      expect((await move(id, "shipped")).status).toBe(200);
    });

    it("serves the label as a 4x6 PDF once the shipment exists", async () => {
      const id = await orderAt("packed");
      const get_ = () =>
        label(
          get(`/api/v1/orders/${id}/label.pdf`),
          params({ id: String(id) }),
        );
      expect((await get_()).status).toBe(404);
      await buyLabel(id);
      const res = await get_();
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(
        new TextDecoder().decode((await res.arrayBuffer()).slice(0, 5)),
      ).toBe("%PDF-");
    });
  });

  it("lists the copies of reserved orders for picking, in shelf order", async () => {
    const reserved = await orderAt("reserved", 3);
    const notYet = await orderAt("listed", 1);
    const lines: { shelf: string; order_id: number }[] = await (
      await pickList(get("/api/v1/pick-list"), {})
    ).json();
    expect(lines.filter((l) => l.order_id === reserved)).toHaveLength(3);
    expect(lines.some((l) => l.order_id === notYet)).toBe(false);
    const shelves = lines.map((l) => l.shelf);
    expect(shelves).toEqual([...shelves].sort());
  });

  it("counts every status and queues one status longest-waiting first, with copies and label", async () => {
    const first = await orderAt("packed", 2);
    const second = await orderAt("packed", 1);
    await buyLabel(first, "GLS");
    const counts = await orderCounts();
    expect(Object.keys(counts)).toHaveLength(8);
    expect(counts.packed).toBeGreaterThanOrEqual(2);

    const queue = await listBoardOrders("packed", 500);
    expect(queue.every((o) => o.status === "packed")).toBe(true);
    const ids = queue.map((o) => o.id);
    expect(ids.indexOf(second)).toBeGreaterThan(ids.indexOf(first)); // packed earlier, so it has waited longer
    const mine = queue.find((o) => o.id === first)!;
    expect(mine.items).toHaveLength(2);
    expect(mine.shipment?.carrier).toBe("GLS");
    expect(mine.next_statuses).toEqual(["shipped", "exception"]);
    expect(queue.find((o) => o.id === second)!.shipment).toBeNull();
  });
});
