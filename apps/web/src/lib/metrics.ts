import { collectDefaultMetrics, register } from "prom-client";

// Next dev re-evaluates modules on reload; registering default metrics twice throws, so guard per process.
const g = globalThis as { dockopsMetrics?: true };
if (!g.dockopsMetrics) {
  collectDefaultMetrics();
  g.dockopsMetrics = true;
}

export { register };
