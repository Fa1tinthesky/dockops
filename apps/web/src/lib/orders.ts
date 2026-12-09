import type { PoolClient } from "pg";
import type { z } from "zod";
import { ApiError } from "@/lib/api/http";
import type {
  Item,
  NewOrder,
  NewShipment,
  Order,
  OrderDetail,
  OrderQuery,
  PickLine,
  Shipment,
} from "@/lib/api/schemas";
import { db, page, tx, type Queryable } from "@/lib/db";
import { ITEM_COLUMNS } from "@/lib/items";
import { emptyCounts, type Counts } from "@/lib/order-board";
import { canTransition, nextStates, type OrderStatus } from "@/lib/order-state";
import { trackingNumber } from "@/lib/shipping";

const ORDER_COLUMNS =
  "id, status, previous_status, customer_name, address, created_at, updated_at";

type OrderRow = Omit<Order, "next_statuses">;

const withNext = (row: OrderRow): Order => ({
  ...row,
  next_statuses: nextStates({
    status: row.status,
    previousStatus: row.previous_status,
  }),
});

export async function listOrders({
  status,
  after,
  limit,
}: z.output<typeof OrderQuery>) {
  const { rows } = await db().query<OrderRow>(
    `select ${ORDER_COLUMNS} from orders
     where ($1::order_status is null or status = $1) and id > $2
     order by id
     limit $3`,
    [status ?? null, after ?? 0, limit + 1],
  );
  const p = page(rows, limit);
  return { ...p, data: p.data.map(withNext) };
}

export async function getOrder(
  id: number,
  q: Queryable = db(),
): Promise<OrderDetail | null> {
  const { rows } = await q.query<OrderRow>(
    `select ${ORDER_COLUMNS} from orders where id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  // Shelf order: the pick list walks the aisles in this order.
  const items = await q.query<Item>(
    `select ${ITEM_COLUMNS} from items join order_items on item_id = id where order_id = $1 order by shelf, id`,
    [id],
  );
  const shipment = await q.query<Shipment>(
    "select id, carrier, tracking_no, status, last_event_at from shipments where order_id = $1",
    [id],
  );
  return {
    ...withNext(rows[0]),
    items: items.rows,
    shipment: shipment.rows[0] ?? null,
  };
}

/**
 * Creates an order holding the given copies. With an idempotency key, a retry (a timeout, a double click)
 * returns the first order instead of creating a second one; created tells the route 201 from 200.
 */
export async function createOrder(
  input: z.output<typeof NewOrder>,
  idempotencyKey: string | null,
) {
  return tx(async (c) => {
    // Insert first: a concurrent request with the same key waits here on the unique index until we commit.
    const inserted = await c.query<{ id: number }>(
      `insert into orders (customer_name, address, idempotency_key) values ($1, $2, $3)
       on conflict (idempotency_key) do nothing
       returning id`,
      [input.customer_name, input.address, idempotencyKey],
    );
    if (!inserted.rows[0]) {
      // shortcut: a replay returns the first order even if its body differs; store a request hash to reject that.
      const existing = await c.query<{ id: number }>(
        "select id from orders where idempotency_key = $1",
        [idempotencyKey],
      );
      return {
        order: (await getOrder(existing.rows[0].id, c))!,
        created: false,
      };
    }
    const orderId = inserted.rows[0].id;

    // Lock the copies so two orders cannot both take the last one. unique(order_items.item_id) backs this up.
    const free = await c.query<{ id: number }>(
      `select id from items
       where id = any($1) and status = 'in_stock'
         and not exists (select 1 from order_items where item_id = items.id)
       for update`,
      [input.item_ids],
    );
    if (free.rows.length !== input.item_ids.length) {
      const freeIds = new Set(free.rows.map((r) => r.id));
      throw new ApiError(409, "Items unavailable", {
        detail:
          "some copies do not exist, are not in stock, or belong to another order",
        unavailable_item_ids: input.item_ids.filter((id) => !freeIds.has(id)),
      });
    }
    await c.query(
      "insert into order_items (order_id, item_id) select $1, unnest($2::bigint[])",
      [orderId, input.item_ids],
    );
    return { order: (await getOrder(orderId, c))!, created: true };
  });
}

/** Moves an order one step. Stock moves in the same transaction, so order and items never disagree. */
export async function transitionOrder(
  id: number,
  to: OrderStatus,
): Promise<OrderDetail> {
  return tx((c) => applyTransition(c, id, to));
}

/** The body of transitionOrder, for callers that need the step inside their own transaction (approvals). */
export async function applyTransition(
  c: PoolClient,
  id: number,
  to: OrderStatus,
): Promise<OrderDetail> {
  const { rows } = await c.query<{
    status: OrderStatus;
    previous_status: OrderStatus | null;
  }>("select status, previous_status from orders where id = $1 for update", [
    id,
  ]);
  if (!rows[0]) throw new ApiError(404, "Order not found");
  const state = {
    status: rows[0].status,
    previousStatus: rows[0].previous_status,
  };
  if (!canTransition(state, to)) {
    throw new ApiError(409, "Illegal transition", {
      detail: `order ${id} cannot go from ${state.status} to ${to}`,
      allowed: nextStates(state),
    });
  }
  if (to === "shipped") {
    const label = await c.query("select 1 from shipments where order_id = $1", [
      id,
    ]);
    if (!label.rows[0])
      throw new ApiError(409, "No shipping label", {
        detail: `print a label for order ${id} before shipping it`,
      });
  }
  await c.query("update orders set status = $2 where id = $1", [id, to]); // the trigger checks again

  // Forward steps only: a requeue returns to a state whose stock change already happened.
  if (state.status !== "exception") {
    if (to === "reserved") await moveStock(c, id, "in_stock", "reserved");
    if (to === "shipped") await moveStock(c, id, "reserved", "sold");
  }
  return (await getOrder(id, c))!;
}

async function moveStock(
  c: PoolClient,
  orderId: number,
  from: Item["status"],
  to: Item["status"],
) {
  const moved = await c.query(
    "update items set status = $3 where id in (select item_id from order_items where order_id = $1) and status = $2",
    [orderId, from, to],
  );
  const total = await c.query<{ n: number }>(
    "select count(*) as n from order_items where order_id = $1",
    [orderId],
  );
  if (moved.rowCount !== total.rows[0].n) {
    // e.g. a copy was withdrawn (damaged) after the order was placed; the whole transition rolls back.
    throw new ApiError(409, "Stock changed", {
      detail: `some items of order ${orderId} are no longer ${from}`,
    });
  }
}

/**
 * Buys the label for a packed order: one shipment per order, with a tracking number in the carrier's format.
 * Asking again returns the existing shipment (created = false), so a double Enter never buys two labels.
 */
export async function createShipment(
  orderId: number,
  { carrier }: z.output<typeof NewShipment>,
) {
  return tx(async (c) => {
    const { rows } = await c.query<{ status: OrderStatus }>(
      "select status from orders where id = $1 for update",
      [orderId],
    );
    if (!rows[0]) throw new ApiError(404, "Order not found");
    const existing = await c.query(
      "select 1 from shipments where order_id = $1",
      [orderId],
    );
    if (!existing.rows[0]) {
      if (rows[0].status !== "packed")
        throw new ApiError(409, "Order not packed", {
          detail: `order ${orderId} is ${rows[0].status}; labels are printed for packed orders`,
        });
      await c.query(
        "insert into shipments (order_id, carrier, tracking_no) values ($1, $2, $3)",
        [orderId, carrier, trackingNumber(carrier)],
      );
    }
    return { order: (await getOrder(orderId, c))!, created: !existing.rows[0] };
  });
}

/** Every copy waiting to be picked (orders in reserved), in shelf order so one walk through the aisles collects them. */
export async function listPickList(): Promise<PickLine[]> {
  // Shelf codes are fixed-width (A-07-3), so text order is aisle, then bay, then level.
  const { rows } = await db().query<PickLine>(
    `select i.shelf, i.id as item_id, oi.order_id, i.isbn, i.title, i.authors, i.condition
     from order_items oi
     join orders o on o.id = oi.order_id
     join items i on i.id = oi.item_id
     where o.status = 'reserved'
     order by i.shelf, i.id`,
  );
  return rows;
}

export type BoardOrder = Pick<
  Order,
  | "id"
  | "status"
  | "previous_status"
  | "customer_name"
  | "address"
  | "next_statuses"
> & {
  updated_at: string;
  items: {
    id: number;
    shelf: string | null;
    title: string;
    authors: string[];
  }[];
  shipment: {
    carrier: string;
    tracking_no: string;
    status: Shipment["status"];
    events: { code: string; occurred_at: string }[]; // newest first
  } | null;
};

/** Orders per status, every status present (zero when empty). */
export async function orderCounts(): Promise<Counts> {
  const { rows } = await db().query<{ status: OrderStatus; n: number }>(
    "select status, count(*)::int as n from orders group by status",
  );
  const counts = emptyCounts();
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

/** One status's orders with their copies and label, longest waiting first: the queue a person works through. */
export async function listBoardOrders(
  status: OrderStatus,
  limit: number,
): Promise<BoardOrder[]> {
  const { rows } = await db().query<Omit<BoardOrder, "next_statuses">>(
    `select o.id, o.status, o.previous_status, o.customer_name, o.address, o.updated_at,
       coalesce(json_agg(json_build_object('id', i.id, 'shelf', i.shelf, 'title', i.title, 'authors', i.authors)
                order by i.shelf, i.id) filter (where i.id is not null), '[]') as items,
       (select json_build_object('carrier', s.carrier, 'tracking_no', s.tracking_no, 'status', s.status,
                 'events', (select coalesce(json_agg(json_build_object('code', t.code, 'occurred_at', t.occurred_at)
                                                     order by t.occurred_at desc, t.id desc), '[]')
                            from tracking_events t where t.shipment_id = s.id))
          from shipments s where s.order_id = o.id) as shipment
     from orders o
     left join order_items oi on oi.order_id = o.id
     left join items i on i.id = oi.item_id
     where o.status = $1
     group by o.id
     order by o.updated_at, o.id
     limit $2`,
    [status, limit],
  );
  return rows.map((r) => ({
    ...r,
    next_statuses: nextStates({
      status: r.status,
      previousStatus: r.previous_status,
    }),
  }));
}
