import { describe, expect, it } from "vitest";
import { describeShelf, formatCzk, parsePriceCzk } from "./intake";

describe("parsePriceCzk", () => {
  it.each([
    ["249", 24900],
    ["249,50", 24950],
    ["249.5", 24950],
    ["1 249", 124900],
    [" 0 ", 0],
  ])("%s -> %i haléřů", (input, cents) => {
    expect(parsePriceCzk(input)).toBe(cents);
  });

  it.each(["", "abc", "-5", "249,505", "1e3", "12,", "1234567"])(
    "rejects %s",
    (input) => {
      expect(parsePriceCzk(input)).toBeNull();
    },
  );
});

describe("formatCzk", () => {
  it("prints whole crowns without decimals and others with two, in Czech format", () => {
    // Intl uses a no-break space before Kč; compare with plain spaces.
    expect(formatCzk(24900).replace(/\s/g, " ")).toBe("249 Kč");
    expect(formatCzk(24950).replace(/\s/g, " ")).toBe("249,50 Kč");
    expect(formatCzk(124900).replace(/\s/g, " ")).toBe("1 249 Kč");
  });
});

describe("describeShelf", () => {
  it("spells out aisle, bay and level", () => {
    expect(describeShelf("B-07-3")).toBe("Aisle B · bay 07 · level 3");
    expect(describeShelf("b-7-3")).toBeNull();
  });
});
