import { describe, expect, it } from "vitest";
import { params, post } from "@/../test/http";
import { db } from "@/lib/db";
import { POST as createItem } from "../../route";
import { POST as withdraw } from "./route";

const newItem = {
  title: "Mis-scanned copy",
  condition: 3,
  shelf: "A-01-1",
  price_cents: 10000,
};
const withdrawIt = (id: number, headers: Record<string, string> = {}) =>
  withdraw(
    post(`/api/v1/items/${id}/withdraw`, {}, headers),
    params({ id: String(id) }),
  );

describe("POST /api/v1/items/{id}/withdraw", () => {
  it("withdraws an in-stock copy, once", async () => {
    const { id } = await (
      await createItem(post("/api/v1/items", newItem), {})
    ).json();
    const res = await withdrawIt(id);
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("withdrawn");
    expect((await withdrawIt(id)).status).toBe(409);
  });

  it("refuses copies that are sold, reserved, or held by an order", async () => {
    const { rows } = await db().query<{ id: number; status: string }>(
      `(select id, status from items where status = 'sold' limit 1)
       union all (select id, status from items where status = 'reserved' limit 1)
       union all (select i.id, i.status from items i join order_items oi on oi.item_id = i.id
                  where i.status = 'in_stock' limit 1)`,
    );
    expect(rows.map((r) => r.status)).toEqual(["sold", "reserved", "in_stock"]);
    for (const { id } of rows)
      expect((await withdrawIt(id)).status, String(id)).toBe(409);
  });

  it("404s unknown items and refuses a cross-site request", async () => {
    expect((await withdrawIt(999999)).status).toBe(404);
    const { id } = await (
      await createItem(post("/api/v1/items", newItem), {})
    ).json();
    expect(
      (await withdrawIt(id, { origin: "https://evil.example" })).status,
    ).toBe(403);
  });
});
