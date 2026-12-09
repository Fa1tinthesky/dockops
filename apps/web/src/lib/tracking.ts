import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Carrier event codes we understand, and the shipment status each one leaves the parcel in.
 * The seed and services/tracker use the same codes. Real carriers each have their own list;
 * a per-carrier mapping would live here.
 */
export const EVENT_STATUS = {
  label_created: "label_created",
  picked_up: "in_transit",
  in_transit: "in_transit",
  out_for_delivery: "out_for_delivery",
  delivered: "delivered",
  address_unknown: "exception",
} as const;

export type EventCode = keyof typeof EVENT_STATUS;
export const EVENT_CODES = Object.keys(EVENT_STATUS) as [
  EventCode,
  ...EventCode[],
];

/** How old a signed request may be. It stops someone who captured one webhook from replaying it later. */
export const SIGNATURE_TOLERANCE_S = 300;

/**
 * The webhook signature, Stripe-style: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.
 * Signing the timestamp with the body means an old request cannot be replayed with a fresh timestamp.
 */
export function sign(secret: string, body: string, t: number): string {
  const mac = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${mac}`;
}

/** True when header is a valid signature of body made with secret within the tolerance window. */
export function verify(
  secret: string,
  header: string | null,
  body: string,
  nowS = Math.floor(Date.now() / 1000),
): boolean {
  const m = header?.match(/^t=(\d{1,12}),v1=([0-9a-f]{64})$/);
  if (!m) return false;
  const t = Number(m[1]);
  if (Math.abs(nowS - t) > SIGNATURE_TOLERANCE_S) return false;
  const want = Buffer.from(sign(secret, body, t).slice(-64), "hex");
  // Constant-time compare: an ordinary !== leaks how many leading bytes matched.
  return timingSafeEqual(want, Buffer.from(m[2], "hex"));
}
