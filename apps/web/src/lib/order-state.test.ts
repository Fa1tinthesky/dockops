import { describe, expect, it } from "vitest";
import {
  canTransition,
  nextStates,
  ORDER_STATUSES,
  TRANSITIONS,
  type OrderStatus,
} from "./order-state";

const at = (
  status: OrderStatus,
  previousStatus: OrderStatus | null = null,
) => ({ status, previousStatus });

describe("order state machine", () => {
  it("walks the happy path one step at a time", () => {
    const path: OrderStatus[] = [
      "received",
      "listed",
      "reserved",
      "picked",
      "packed",
      "shipped",
      "delivered",
    ];
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(at(path[i]), path[i + 1])).toBe(true);
    }
  });

  it("allows exactly the forward step and exception from every state", () => {
    // Exhaustive: every (from, to) pair outside exception, checked against the static table.
    for (const from of ORDER_STATUSES.filter((s) => s !== "exception")) {
      for (const to of ORDER_STATUSES) {
        const expected = TRANSITIONS.some(([f, t]) => f === from && t === to);
        expect(canTransition(at(from), to), `${from} -> ${to}`).toBe(expected);
      }
    }
  });

  it("rejects skipping steps, going backwards and staying put", () => {
    expect(canTransition(at("received"), "shipped")).toBe(false);
    expect(canTransition(at("packed"), "picked")).toBe(false);
    expect(canTransition(at("listed"), "listed")).toBe(false);
  });

  it("delivered can only go to exception", () => {
    expect(nextStates(at("delivered"))).toEqual(["exception"]);
  });

  it("requeue returns only to the state the order failed from", () => {
    const failed = at("exception", "picked");
    expect(nextStates(failed)).toEqual(["picked"]);
    expect(canTransition(failed, "packed")).toBe(false);
    expect(canTransition(failed, "received")).toBe(false);
  });

  it("an exception without a previous state has nowhere to go", () => {
    expect(nextStates(at("exception"))).toEqual([]);
  });

  it("has 13 transitions, like order_transitions", () => {
    expect(TRANSITIONS).toHaveLength(13);
  });
});
