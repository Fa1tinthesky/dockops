import pino from "pino";

/**
 * One JSON line per event on stdout; Alloy ships it to Loki, where fields like `path` and `status` filter.
 * LOG_LEVEL overrides the level; tests are silent unless they ask. Never log addresses or other customer data.
 */
export const log = pino({
  level: process.env.LOG_LEVEL ?? (process.env.VITEST ? "silent" : "info"),
  base: { service: "web" },
  formatters: { level: (label) => ({ level: label }) }, // "error", not 50: readable in Loki queries
  timestamp: pino.stdTimeFunctions.isoTime,
});
