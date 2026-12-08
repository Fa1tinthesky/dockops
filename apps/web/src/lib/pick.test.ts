import { describe, expect, it } from "vitest";
import type { PickLine } from "@/lib/api/schemas";
import { nextUnticked, orderComplete, orderProgress } from "./pick";

const line = (item_id: number, order_id: number, shelf: string): PickLine => ({
  shelf,
  item_id,
  order_id,
  isbn: null,
  title: `Book ${item_id}`,
  authors: [],
  condition: 2,
});
// Two orders interleaved by shelf, as the walk meets them.
const lines = [
  line(1, 100, "A-01-1"),
  line(2, 200, "A-03-2"),
  line(3, 100, "B-07-3"),
];

describe("pick", () => {
  it("completes an order only when all its copies are ticked", () => {
    expect(orderComplete(lines, new Set([1]), 100)).toBe(false);
    expect(orderComplete(lines, new Set([1, 3]), 100)).toBe(true);
    expect(orderProgress(lines, new Set([1]), 100)).toEqual({
      ticked: 1,
      total: 2,
    });
  });

  it("walks forward to the next unticked copy, wrapping back for one left behind", () => {
    expect(nextUnticked(lines, new Set([1]), 0)).toBe(1);
    expect(nextUnticked(lines, new Set([2]), 1)).toBe(2);
    expect(nextUnticked(lines, new Set([2, 3]), 2)).toBe(0);
    expect(nextUnticked(lines, new Set([1, 2, 3]), 2)).toBe(2);
    expect(nextUnticked([], new Set(), 0)).toBe(0);
  });
});
