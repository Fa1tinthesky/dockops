// Carriers and tracking numbers. There is no real carrier API: a "label purchase" makes a number in the carrier's
// real format (same formats as supabase/seed.sql), and the tracker service (step 6) simulates its events.

export const CARRIERS = [
  "PPL",
  "DPD",
  "GLS",
  "Zásilkovna",
  "Česká pošta",
] as const;
export type Carrier = (typeof CARRIERS)[number];

const digits = (n: number) =>
  String(Math.floor(Math.random() * 10 ** n)).padStart(n, "0");

/** A tracking number in the carrier's format; collisions are left to the unique (carrier, tracking_no) index. */
export function trackingNumber(carrier: Carrier): string {
  switch (carrier) {
    case "Česká pošta":
      return `DR${digits(9)}CZ`;
    case "Zásilkovna":
      return `Z${digits(10)}`;
    case "DPD":
      return digits(14);
    default:
      return digits(11);
  }
}

const DEFAULT_SHIP_FROM = "DOCK/OPS Books, Skladová 1, 100 00 Praha 10, CZ";

/** The sender block printed on labels: SHIP_FROM in the environment, one line per comma-separated part. */
export const shipFrom = (): string[] =>
  (process.env.SHIP_FROM || DEFAULT_SHIP_FROM).split(",").map((l) => l.trim());
