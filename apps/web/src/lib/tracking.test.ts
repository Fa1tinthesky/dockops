import { describe, expect, it } from "vitest";
import { scanLabel } from "./tracking";

describe("scanLabel", () => {
  it("names known codes and passes unknown ones through", () => {
    expect(scanLabel("out_for_delivery")).toBe("Out for delivery");
    expect(scanLabel("customs_hold")).toBe("customs_hold");
    expect(scanLabel("constructor")).toBe("constructor"); // not a key of every object
  });
});
