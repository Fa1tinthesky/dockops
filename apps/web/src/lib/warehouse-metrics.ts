// Warehouse state as gauges, read from the database when Prometheus scrapes. Kept apart from lib/metrics.ts,
// which the API layer imports: these need the order queries, which import the API layer themselves.
import { Gauge } from "prom-client";
import { log } from "@/lib/log";
import { register } from "@/lib/metrics";
import { orderCounts } from "@/lib/orders";
import { listStuckParcels } from "@/lib/shipments";

/** Hours without a carrier scan before a parcel counts as stuck; the agent's stuck_parcels tool uses 48 too. */
export const STUCK_HOURS = 48;

// A dead database must not fail the whole scrape: process and API metrics still matter most then.
// The gauge keeps its last value, and /readyz already reports the database as down.
async function guarded(name: string, read: () => Promise<void>) {
  try {
    await read();
  } catch (err) {
    log.warn(
      { metric: name, err: err instanceof Error ? err.message : String(err) },
      "gauge not updated",
    );
  }
}

if (!register.getSingleMetric("dockops_orders")) {
  new Gauge({
    name: "dockops_orders",
    help: "Orders in each status right now.",
    labelNames: ["status"],
    async collect() {
      await guarded("dockops_orders", async () => {
        for (const [status, n] of Object.entries(await orderCounts()))
          this.set({ status }, n);
      });
    },
  });
  new Gauge({
    name: "dockops_stuck_parcels",
    help: `Shipped parcels with a failed delivery or no carrier scan for ${STUCK_HOURS} hours.`,
    async collect() {
      await guarded("dockops_stuck_parcels", async () =>
        this.set((await listStuckParcels(STUCK_HOURS)).length),
      );
    },
  });
}
