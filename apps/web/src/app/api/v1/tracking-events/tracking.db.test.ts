import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE, get, params, post } from "@/../test/http";
import { db } from "@/lib/db";
import { listBoardOrders } from "@/lib/orders";
import { sign } from "@/lib/api/signature";
import { GET as inFlight } from "../shipments/in-flight/route";
import { POST as shipment } from "../orders/[id]/shipment/route";
import { POST as transition } from "../orders/[id]/transitions/route";
import { POST as createOrder } from "../orders/route";
import { POST as track } from "./route";

const SECRET = "test-secret";
const send = (req: Request) => track(req, {});

/** A new order, walked to shipped with a GLS label. */
async function shippedParcel() {
  const free = await db().query<{ id: number }>(
    `select id from items where status = 'in_stock'
       and not exists (select 1 from order_items where item_id = items.id)
     order by id limit 1`,
  );
  const order = await (
    await createOrder(
      post("/api/v1/orders", {
        customer_name: "Test Customer",
        address: {
          street: "Lipová 1",
          city: "Brno",
          postal_code: "602 00",
          country: "CZ",
        },
        item_ids: [free.rows[0].id],
      }),
      {},
    )
  ).json();
  const id = String(order.id);
  for (const to of ["listed", "reserved", "picked", "packed"])
    await transition(
      post(`/api/v1/orders/${id}/transitions`, { to }),
      params({ id }),
    );
  const labelled = await (
    await shipment(
      post(`/api/v1/orders/${id}/shipment`, { carrier: "GLS" }),
      params({ id }),
    )
  ).json();
  await transition(
    post(`/api/v1/orders/${id}/transitions`, { to: "shipped" }),
    params({ id }),
  );
  return {
    orderId: order.id as number,
    trackingNo: labelled.shipment.tracking_no as string,
  };
}

/** A signed webhook request, as services/tracker sends it. */
function event(
  trackingNo: string,
  code: string,
  occurredAt: string,
  { secret = SECRET, carrier = "GLS" } = {},
) {
  const body = JSON.stringify({
    carrier,
    tracking_no: trackingNo,
    code,
    occurred_at: occurredAt,
  });
  return new Request(`${BASE}/api/v1/tracking-events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "tracker-signature": sign(secret, body, Math.floor(Date.now() / 1000)),
    },
    body,
  });
}

/** The in-flight list, signed over the empty body as services/tracker asks for it. */
const signedGet = () =>
  new Request(`${BASE}/api/v1/shipments/in-flight`, {
    headers: {
      "tracker-signature": sign(SECRET, "", Math.floor(Date.now() / 1000)),
    },
  });

const orderStatus = async (id: number) =>
  (
    await db().query<{ status: string }>(
      "select status from orders where id = $1",
      [id],
    )
  ).rows[0].status;

// stubEnv is undone after each test even when one fails, so a failure cannot leak into the next test.
beforeEach(() => {
  vi.stubEnv("TRACKER_WEBHOOK_SECRET", SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("tracking webhook", () => {
  it("moves the parcel with each newer event and delivers the order at the end", async () => {
    const { orderId, trackingNo } = await shippedParcel();
    const res = await send(
      event(trackingNo, "picked_up", "2026-12-01T08:00:00Z"),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      status: "in_transit",
      last_event_at: "2026-12-01T08:00:00.000Z",
    });

    await send(event(trackingNo, "out_for_delivery", "2026-12-02T07:00:00Z"));
    expect(await orderStatus(orderId)).toBe("shipped");
    const done = await send(
      event(trackingNo, "delivered", "2026-12-02T13:00:00Z"),
    );
    expect((await done.json()).status).toBe("delivered");
    expect(await orderStatus(orderId)).toBe("delivered");

    const board = await listBoardOrders("delivered", 500);
    expect(board.find((o) => o.id === orderId)?.shipment).toMatchObject({
      status: "delivered",
      events: [
        { code: "delivered" },
        { code: "out_for_delivery" },
        { code: "picked_up" },
      ],
    });
  });

  it("treats a resend as a no-op and never lets a late event roll the status back", async () => {
    const { trackingNo } = await shippedParcel();
    await send(event(trackingNo, "out_for_delivery", "2026-12-02T07:00:00Z"));
    const again = await send(
      event(trackingNo, "out_for_delivery", "2026-12-02T07:00:00Z"),
    );
    expect(again.status).toBe(200);

    const late = await send(
      event(trackingNo, "picked_up", "2026-12-01T08:00:00Z"),
    );
    expect(late.status).toBe(201); // recorded in the history...
    expect(await late.json()).toMatchObject({ status: "out_for_delivery" }); // ...but the parcel stays put
    const history = await db().query(
      "select 1 from tracking_events t join shipments s on s.id = t.shipment_id where s.tracking_no = $1",
      [trackingNo],
    );
    expect(history.rowCount).toBe(2);
  });

  it("marks only the parcel on a failed delivery; the order waits for a person", async () => {
    const { orderId, trackingNo } = await shippedParcel();
    const res = await send(
      event(trackingNo, "address_unknown", "2026-12-03T10:00:00Z"),
    );
    expect((await res.json()).status).toBe("exception");
    expect(await orderStatus(orderId)).toBe("shipped");
  });

  it("refuses a bad signature, an unknown parcel, an unknown code, and works only with a secret set", async () => {
    const { trackingNo } = await shippedParcel();
    const at = "2026-12-01T08:00:00Z";
    expect(
      (await send(event(trackingNo, "picked_up", at, { secret: "guess" })))
        .status,
    ).toBe(401);
    expect(
      (await send(event(trackingNo, "picked_up", at, { carrier: "DPD" })))
        .status,
    ).toBe(404);
    expect((await send(event(trackingNo, "lost_at_sea", at))).status).toBe(422);

    vi.stubEnv("TRACKER_WEBHOOK_SECRET", "");
    expect((await send(event(trackingNo, "picked_up", at))).status).toBe(503);
  });

  it("refuses a browser request before reading it, even a correctly signed one", async () => {
    const { trackingNo } = await shippedParcel();
    const req = event(trackingNo, "picked_up", "2026-12-01T08:00:00Z");
    req.headers.set("origin", "https://evil.example");
    const res = await send(req);
    expect(res.status).toBe(403);
    expect(req.bodyUsed).toBe(false);
  });

  it("lists in-flight parcels only for a signed request", async () => {
    expect(
      (await inFlight(get("/api/v1/shipments/in-flight"), {})).status,
    ).toBe(401);
    expect((await inFlight(signedGet(), {})).status).toBe(200);
  });

  it("lists in-flight parcels with their last event until they are delivered or fail", async () => {
    const moving = await shippedParcel();
    const failing = await shippedParcel();
    const list = async () =>
      (await (await inFlight(signedGet(), {})).json()) as {
        tracking_no: string;
        last_code: string | null;
        since: string;
      }[];

    const fresh = (await list()).find(
      (p) => p.tracking_no === moving.trackingNo,
    );
    expect(fresh).toMatchObject({ carrier: "GLS", last_code: null });

    await send(event(moving.trackingNo, "in_transit", "2026-12-04T09:00:00Z"));
    await send(
      event(failing.trackingNo, "address_unknown", "2026-12-04T09:00:00Z"),
    );
    const now = await list();
    expect(now.find((p) => p.tracking_no === moving.trackingNo)).toMatchObject({
      last_code: "in_transit",
      since: "2026-12-04T09:00:00.000Z",
    });
    expect(
      now.find((p) => p.tracking_no === failing.trackingNo),
    ).toBeUndefined();
  });
});
