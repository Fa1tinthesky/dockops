import { describe, expect, it } from "vitest";
import { labelSign } from "./labels";

const text = (parts: ReturnType<typeof labelSign>["message"]) =>
  parts.map((p) => (typeof p === "string" ? p : p.code)).join("");

describe("labelSign", () => {
  it("walks one order from courier to label to shipping", () => {
    const order = { id: 10025, shipment: null };
    expect(text(labelSign(order, undefined).message)).toBe(
      "Choose a courier for order 10025",
    );
    expect(text(labelSign(order, "GLS").message)).toBe(
      "Print the GLS label for order 10025",
    );
    const labelled = { id: 10025, shipment: { carrier: "GLS" } };
    expect(text(labelSign(labelled, "DPD").message)).toBe(
      "Ship order 10025 with GLS",
    ); // the bought label wins
  });

  it("sets the order ID in mono", () => {
    expect(
      labelSign({ id: 7, shipment: null }, undefined).message,
    ).toContainEqual({ code: "7" });
  });

  it("says when nothing is packed", () => {
    expect(text(labelSign(undefined, undefined).message)).toBe(
      "No parcels to label",
    );
  });
});
