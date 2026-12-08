import { afterEach, describe, expect, it, vi } from "vitest";
import { CARRIERS, shipFrom, trackingNumber } from "./shipping";

describe("trackingNumber", () => {
  it.each([
    ["Česká pošta", /^DR\d{9}CZ$/],
    ["Zásilkovna", /^Z\d{10}$/],
    ["DPD", /^\d{14}$/],
    ["PPL", /^\d{11}$/],
    ["GLS", /^\d{11}$/],
  ] as const)("%s numbers match %s", (carrier, format) => {
    for (let i = 0; i < 50; i++)
      expect(trackingNumber(carrier)).toMatch(format);
  });

  it("covers every carrier the API accepts", () => {
    for (const c of CARRIERS) expect(trackingNumber(c)).toBeTruthy();
  });
});

describe("shipFrom", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("defaults to the DOCK/OPS shop", () => {
    vi.stubEnv("SHIP_FROM", "");
    expect(shipFrom()[0]).toBe("DOCK/OPS Books");
  });

  it("reads SHIP_FROM, one line per comma-separated part", () => {
    vi.stubEnv("SHIP_FROM", "Knihy s.r.o., Dlouhá 5 ,  110 00 Praha 1");
    expect(shipFrom()).toEqual(["Knihy s.r.o.", "Dlouhá 5", "110 00 Praha 1"]);
  });
});
