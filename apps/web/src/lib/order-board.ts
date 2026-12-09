// The Orders screen's pure parts: which status needs a person now, and how long an order has waited.
import type { SignPart } from "@/lib/intake";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/order-state";

export type Counts = Record<OrderStatus, number>;

export type BoardSign = {
  status: OrderStatus;
  icon: "arrow" | "alert";
  message: string;
  detail: SignPart[];
  figureLabel: string;
};

export const statusLabel = (s: OrderStatus) => s[0].toUpperCase() + s.slice(1);

const enter = { code: "Enter" };

// The steps a person does, in the order to do them; exception comes first because it is stuck.
// Shipped and delivered wait on the carrier, not on anyone here.
const SIGNS: [
  OrderStatus,
  (n: number, one: boolean) => Omit<BoardSign, "status">,
][] = [
  [
    "exception",
    (n, one) => ({
      icon: "alert",
      message: `${n} ${one ? "order is" : "orders are"} stuck in exception`,
      detail: [
        `Check ${one ? "it" : "each one"}, then press `,
        enter,
        " to send it back where it was.",
      ],
      figureLabel: "in exception",
    }),
  ],
  [
    "received",
    (n, one) => ({
      icon: "arrow",
      message: `List ${n} new ${one ? "order" : "orders"}`,
      detail: ["Check the address and copies, then press ", enter, "."],
      figureLabel: "received",
    }),
  ],
  [
    "listed",
    (n, one) => ({
      icon: "arrow",
      message: `Reserve copies for ${n} ${one ? "order" : "orders"}`,
      detail: ["Press ", enter, " to hold an order's copies for it."],
      figureLabel: "listed",
    }),
  ],
  [
    "reserved",
    (n, one) => ({
      icon: "arrow",
      message: `Pick ${n} ${one ? "order" : "orders"}`,
      detail: ["Press ", { code: "P" }, " for the pick list in shelf order."],
      figureLabel: "to pick",
    }),
  ],
  [
    "picked",
    (n, one) => ({
      icon: "arrow",
      message: `Pack ${n} ${one ? "order" : "orders"}`,
      detail: ["Box the copies, then press ", enter, "."],
      figureLabel: "to pack",
    }),
  ],
  [
    "packed",
    (n, one) => ({
      icon: "arrow",
      message: `Ship ${n} packed ${one ? "order" : "orders"}`,
      detail: [
        "Press ",
        { code: "L" },
        " for the label queue: an order cannot ship without one.",
      ],
      figureLabel: "to ship",
    }),
  ],
];

/** The one next action for the whole screen, and the status the route strip opens on. */
export function boardSign(counts: Counts): BoardSign & { figure: number } {
  for (const [status, sign] of SIGNS)
    if (counts[status] > 0)
      return {
        status,
        figure: counts[status],
        ...sign(counts[status], counts[status] === 1),
      };
  return {
    status: "received",
    figure: 0,
    icon: "arrow",
    message: "Nothing is waiting",
    detail: ["New orders appear under Received."],
    figureLabel: "waiting",
  };
}

export const emptyCounts = (): Counts =>
  Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Counts;

/** How long since a time, as the bench reads it: "4 min", "2 h 14 min", "1 d 3 h". */
export function waited(since: string, now = Date.now()): string {
  const min = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${String(min % 60).padStart(2, "0")} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

// Carrier scans in the warehouse's words. A code we have no words for shows as sent.
const SCANS: Record<string, string> = {
  label_created: "Label printed",
  picked_up: "Picked up by the courier",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  address_unknown: "Not delivered: address unknown",
};
export const scanLabel = (code: string) => SCANS[code] ?? code;

/** When a scan happened, in warehouse time: "9 Dec, 14:05". */
export const scanTime = (at: string) =>
  new Date(at).toLocaleString("en-GB", {
    timeZone: "Europe/Prague",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
