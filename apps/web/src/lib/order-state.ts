// Order state machine. Postgres enforces the same rules (order_transitions + trigger); this copy lets the UI
// show only legal actions and the API answer 409 before a round trip. order-state.db.test.ts keeps them in sync.

export const ORDER_STATUSES = [
  "received",
  "listed", // validated and queued, waiting for stock to be reserved
  "reserved",
  "picked",
  "packed",
  "shipped",
  "delivered",
  "exception",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const FORWARD: Partial<Record<OrderStatus, OrderStatus>> = {
  received: "listed",
  listed: "reserved",
  reserved: "picked",
  picked: "packed",
  packed: "shipped",
  shipped: "delivered",
};

/** The static table, as stored in order_transitions: forward steps plus "any state -> exception". */
export const TRANSITIONS: ReadonlyArray<readonly [OrderStatus, OrderStatus]> = [
  ...Object.entries(FORWARD).map(
    ([from, to]) => [from as OrderStatus, to] as const,
  ),
  ...ORDER_STATUSES.filter((s) => s !== "exception").map(
    (s) => [s, "exception"] as const,
  ),
];

export interface OrderState {
  status: OrderStatus;
  /** Set only while status is exception: the state a requeue returns to. */
  previousStatus: OrderStatus | null;
}

export function nextStates({
  status,
  previousStatus,
}: OrderState): OrderStatus[] {
  if (status === "exception") return previousStatus ? [previousStatus] : [];
  const forward = FORWARD[status];
  return forward ? [forward, "exception"] : ["exception"];
}

export function canTransition(order: OrderState, to: OrderStatus): boolean {
  return nextStates(order).includes(to);
}
