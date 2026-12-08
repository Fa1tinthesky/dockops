import type { z } from "zod";
import { ApiError } from "@/lib/api/http";
import { db, page, type Queryable } from "@/lib/db";
import type { Item, ItemQuery, NewItem } from "@/lib/api/schemas";

// Listed explicitly so a new column never leaks into the API by accident.
export const ITEM_COLUMNS =
  "id, isbn, title, authors, condition, shelf, price_cents, status, created_at, updated_at";

export async function listItems({
  status,
  q,
  after,
  limit,
}: z.output<typeof ItemQuery>) {
  // Escape LIKE wildcards so "100%" searches for the text, not for "100 followed by anything".
  const like = q === undefined ? null : `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const { rows } = await db().query<Item>(
    `select ${ITEM_COLUMNS} from items
     where ($1::item_status is null or status = $1)
       and ($2::text is null or title ilike $2 or isbn = $3
            or exists (select 1 from unnest(authors) a where a ilike $2))
       and id > $4
     order by id
     limit $5`,
    [status ?? null, like, q ?? null, after ?? 0, limit + 1],
  );
  return page(rows, limit);
}

export async function getItem(
  id: number,
  q: Queryable = db(),
): Promise<Item | null> {
  const { rows } = await q.query<Item>(
    `select ${ITEM_COLUMNS} from items where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function createItem(
  input: z.output<typeof NewItem>,
  idempotencyKey: string | null,
): Promise<{ item: Item; created: boolean }> {
  // A concurrent request with the same key waits on the unique index until the first commits, then does nothing.
  const { rows } = await db().query<Item>(
    `insert into items (isbn, title, authors, condition, shelf, price_cents, idempotency_key)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (idempotency_key) do nothing
     returning ${ITEM_COLUMNS}`,
    [
      input.isbn,
      input.title,
      input.authors,
      input.condition,
      input.shelf,
      input.price_cents,
      idempotencyKey,
    ],
  );
  if (rows[0]) return { item: rows[0], created: true };
  // shortcut: a replay returns the first copy even if its body differs, as for orders.
  const first = await db().query<Item>(
    `select ${ITEM_COLUMNS} from items where idempotency_key = $1`,
    [idempotencyKey],
  );
  return { item: first.rows[0], created: false };
}

/**
 * Takes a copy out of stock (damaged, lost, or added by mistake at intake). The row stays, marked withdrawn,
 * so nothing disappears without a trace. Only a copy that is in stock and in no order can be withdrawn.
 */
export async function withdrawItem(id: number): Promise<Item> {
  const { rows } = await db().query<Item>(
    `update items set status = 'withdrawn'
     where id = $1 and status = 'in_stock' and not exists (select 1 from order_items where item_id = $1)
     returning ${ITEM_COLUMNS}`,
    [id],
  );
  if (rows[0]) return rows[0];
  const item = await getItem(id);
  if (!item) throw new ApiError(404, "Item not found");
  throw new ApiError(409, "Item cannot be withdrawn", {
    detail:
      item.status === "in_stock"
        ? `item ${id} belongs to an order`
        : `item ${id} is ${item.status}`,
  });
}
