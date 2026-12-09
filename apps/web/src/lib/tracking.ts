/**
 * Carrier event codes we understand: the shipment status each one leaves the parcel in, and how the
 * Orders screen says it. One table, so a new code cannot get a status without words or the reverse.
 * The seed and services/tracker use the same codes. Real carriers each have their own list;
 * a per-carrier mapping would live here. Safe to import in the browser.
 */
export const EVENTS = {
  label_created: { status: "label_created", label: "Label printed" },
  picked_up: { status: "in_transit", label: "Picked up by the courier" },
  in_transit: { status: "in_transit", label: "In transit" },
  out_for_delivery: { status: "out_for_delivery", label: "Out for delivery" },
  delivered: { status: "delivered", label: "Delivered" },
  address_unknown: {
    status: "exception",
    label: "Not delivered: address unknown",
  },
} as const;

export type EventCode = keyof typeof EVENTS;
export const EVENT_CODES = Object.keys(EVENTS) as [EventCode, ...EventCode[]];

/** A scan in the warehouse's words; a code we have no words for shows as sent. */
export const scanLabel = (code: string) =>
  Object.hasOwn(EVENTS, code) ? EVENTS[code as EventCode].label : code;
