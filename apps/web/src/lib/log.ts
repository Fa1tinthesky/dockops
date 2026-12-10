import pino from "pino";

/**
 * An error without the fields where Postgres puts row values ("Failing row contains (...)"): those can
 * hold customer names and addresses. Name, message, code, constraint and stack are enough to debug.
 */
export function safeErr(err: unknown) {
  if (!(err instanceof Error)) return { message: String(err) };
  const out: Record<string, unknown> = { ...pino.stdSerializers.err(err) };
  delete out.detail;
  delete out.where;
  return out;
}

/**
 * One JSON line per event on stdout; Alloy ships it to Loki, where fields like `path` and `status` filter.
 * LOG_LEVEL overrides the level; tests are silent unless they ask. Never log addresses or other customer data.
 */
export const log = pino({
  level: process.env.LOG_LEVEL ?? (process.env.VITEST ? "silent" : "info"),
  base: { service: "web" },
  formatters: { level: (label) => ({ level: label }) }, // "error", not 50: readable in Loki queries
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: { err: safeErr },
});
