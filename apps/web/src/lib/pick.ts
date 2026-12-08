// The Pick screen's pure parts: a walk through the shelves, ticking copies into the tote.
import type { PickLine } from "@/lib/api/schemas";

/** Whether every copy of an order is ticked: then the order is picked. */
export const orderComplete = (
  lines: PickLine[],
  ticked: ReadonlySet<number>,
  orderId: number,
) => lines.every((l) => l.order_id !== orderId || ticked.has(l.item_id));

/** Ticked and total copies of one order, for the "1/3" beside each line. */
export function orderProgress(
  lines: PickLine[],
  ticked: ReadonlySet<number>,
  orderId: number,
) {
  const mine = lines.filter((l) => l.order_id === orderId);
  return {
    ticked: mine.filter((l) => ticked.has(l.item_id)).length,
    total: mine.length,
  };
}

/** The next copy to fetch: the first unticked line at or after `from`, else the first unticked one before it. */
export function nextUnticked(
  lines: PickLine[],
  ticked: ReadonlySet<number>,
  from: number,
): number {
  const after = lines.findIndex((l, i) => i >= from && !ticked.has(l.item_id));
  if (after !== -1) return after;
  const before = lines.findIndex((l) => !ticked.has(l.item_id));
  return before === -1 ? Math.min(from, Math.max(lines.length - 1, 0)) : before;
}

/** When a pick sheet was printed, in the warehouse's time zone. */
export const printedAt = (now = new Date()) =>
  now.toLocaleString("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Prague",
  });
