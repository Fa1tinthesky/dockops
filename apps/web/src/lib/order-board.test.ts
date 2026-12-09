import { describe, expect, it } from "vitest";
import {
  boardSign,
  emptyCounts,
  scanLabel,
  scanTime,
  waited,
} from "./order-board";

const counts = (c: Partial<ReturnType<typeof emptyCounts>>) => ({
  ...emptyCounts(),
  ...c,
});

describe("boardSign", () => {
  it("puts stuck orders first, whatever else is waiting", () => {
    const s = boardSign(counts({ exception: 3, received: 6, reserved: 2 }));
    expect(s).toMatchObject({ status: "exception", icon: "alert", figure: 3 });
    expect(s.message).toBe("3 orders are stuck in exception");
  });

  it("then signs the earliest step with orders waiting, in the singular for one", () => {
    const s = boardSign(counts({ reserved: 1, packed: 4, shipped: 9 }));
    expect(s).toMatchObject({
      status: "reserved",
      figure: 1,
      message: "Pick 1 order",
    });
  });

  it("never signs work that waits on the carrier", () => {
    const s = boardSign(counts({ shipped: 10, delivered: 9 }));
    expect(s).toMatchObject({
      status: "received",
      figure: 0,
      message: "Nothing is waiting",
    });
  });
});

describe("waited", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const ago = (min: number) =>
    waited(new Date(now - min * 60_000).toISOString(), now);

  it("reads in minutes, hours and days", () => {
    expect(ago(0)).toBe("0 min");
    expect(ago(59)).toBe("59 min");
    expect(ago(60 + 4)).toBe("1 h 04 min");
    expect(ago(27 * 60 + 30)).toBe("1 d 3 h");
  });

  it("does not go negative when clocks disagree", () => {
    expect(ago(-5)).toBe("0 min");
  });
});

describe("scans", () => {
  it("names known codes and passes unknown ones through", () => {
    expect(scanLabel("out_for_delivery")).toBe("Out for delivery");
    expect(scanLabel("customs_hold")).toBe("customs_hold");
  });

  it("shows the time in Prague, the warehouse's clock", () => {
    expect(scanTime("2026-12-09T13:05:00Z")).toBe("9 Dec, 14:05");
    expect(scanTime("2026-07-01T22:30:00+00:00")).toBe("2 Jul, 00:30"); // summer time, and the JSON form Postgres sends
  });
});
