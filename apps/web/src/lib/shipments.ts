import type { z } from "zod";
import { ApiError } from "@/lib/api/http";
import type {
  InFlightShipment,
  Shipment,
  TrackingEvent,
} from "@/lib/api/schemas";
import { db, tx } from "@/lib/db";
import type { OrderStatus } from "@/lib/order-state";
import { EVENTS } from "@/lib/tracking";

/**
 * Records one carrier event. A resend of the same event changes nothing (created = false).
 * Only an event newer than the last one moves the parcel's status, so late arrivals cannot roll it back.
 * Delivered is a fact the carrier reports, so it moves the order too; a failed delivery does not,
 * because deciding the order is an exception is a judgement call (the ops agent proposes it, a person approves).
 */
export async function recordTrackingEvent(
  e: z.output<typeof TrackingEvent>,
): Promise<{ shipment: Shipment; created: boolean }> {
  return tx(async (c) => {
    // Lock the shipment and its order: two events for one parcel are applied one after the other.
    const { rows } = await c.query<{
      id: number;
      last_event_at: string | null;
      order_id: number;
      order_status: OrderStatus;
    }>(
      `select s.id, s.last_event_at, o.id as order_id, o.status as order_status
       from shipments s join orders o on o.id = s.order_id
       where s.carrier = $1 and s.tracking_no = $2
       for update`,
      [e.carrier, e.tracking_no],
    );
    const s = rows[0];
    if (!s)
      throw new ApiError(404, "Shipment not found", {
        detail: `no ${e.carrier} parcel ${e.tracking_no}`,
      });

    const inserted = await c.query(
      `insert into tracking_events (shipment_id, code, occurred_at, payload) values ($1, $2, $3, $4)
       on conflict (shipment_id, code, occurred_at) do nothing`,
      [s.id, e.code, e.occurred_at, e.payload],
    );
    const created = inserted.rowCount === 1;
    const newest =
      s.last_event_at === null ||
      Date.parse(e.occurred_at) >= Date.parse(s.last_event_at);

    if (created && newest) {
      const status = EVENTS[e.code].status;
      await c.query(
        "update shipments set status = $2, last_event_at = $3 where id = $1",
        [s.id, status, e.occurred_at],
      );
      if (status === "delivered" && s.order_status === "shipped") {
        await c.query("update orders set status = 'delivered' where id = $1", [
          s.order_id,
        ]); // the state machine trigger checks shipped -> delivered
      }
    }
    const shipment = await c.query<Shipment>(
      "select id, carrier, tracking_no, status, last_event_at from shipments where id = $1",
      [s.id],
    );
    return { shipment: shipment.rows[0], created };
  });
}

/** Parcels the carrier still has, for the tracker simulation: shipped orders not yet delivered or failed. */
export async function listInFlight(): Promise<InFlightShipment[]> {
  // An order's updated_at is when it shipped: nothing else updates a shipped order.
  const { rows } = await db().query<InFlightShipment>(
    `select s.carrier, s.tracking_no,
       (select code from tracking_events t where t.shipment_id = s.id
        order by occurred_at desc, id desc limit 1) as last_code,
       coalesce(s.last_event_at, o.updated_at) as since
     from shipments s join orders o on o.id = s.order_id
     where o.status = 'shipped' and s.status not in ('delivered', 'exception')
     order by s.id`,
  );
  return rows;
}

export type StuckParcel = {
  order_id: number;
  customer_name: string;
  city: string;
  carrier: string;
  tracking_no: string;
  problem: "no_scan" | "delivery_failed";
  last_code: string | null;
  last_scan_at: string;
  hours_since: number;
};

/**
 * Shipped orders whose parcel needs a person: the carrier has not scanned it for `hours`, or reported
 * a failed delivery. Orders already in exception are left out; someone is on them.
 */
export async function listStuckParcels(hours: number): Promise<StuckParcel[]> {
  const { rows } = await db().query<StuckParcel>(
    `select o.id as order_id, o.customer_name, o.address ->> 'city' as city, s.carrier, s.tracking_no,
       case when s.status = 'exception' then 'delivery_failed' else 'no_scan' end as problem,
       (select code from tracking_events t where t.shipment_id = s.id
        order by occurred_at desc, id desc limit 1) as last_code,
       coalesce(s.last_event_at, o.updated_at) as last_scan_at,
       floor(extract(epoch from now() - coalesce(s.last_event_at, o.updated_at)) / 3600)::int as hours_since
     from shipments s join orders o on o.id = s.order_id
     where o.status = 'shipped'
       and (s.status = 'exception' or coalesce(s.last_event_at, o.updated_at) < now() - make_interval(hours => $1))
     order by last_scan_at`,
    [hours],
  );
  return rows;
}

/** One order's carrier scans, newest first. */
export async function orderScans(orderId: number) {
  const { rows } = await db().query<{ code: string; occurred_at: string }>(
    `select t.code, t.occurred_at from tracking_events t join shipments s on s.id = t.shipment_id
     where s.order_id = $1 order by t.occurred_at desc, t.id desc`,
    [orderId],
  );
  return rows;
}
