import { Pool, types, type PoolClient } from "pg";
import { log } from "@/lib/log";

// bigint (int8) ids and counts arrive as strings by default, since they can exceed 2^53.
// Ours are identity ids and row counts, far below that, so plain numbers are safe and simpler for clients.
types.setTypeParser(types.builtins.INT8, Number);
// timestamptz as ISO 8601 strings, the form the API returns (millisecond precision is enough here).
types.setTypeParser(types.builtins.TIMESTAMPTZ, (v) =>
  new Date(v).toISOString(),
);

export type Queryable = Pool | PoolClient;

const g = globalThis as { dockopsPool?: Pool };

/** One pool per process, created on first use. Kept on globalThis because Next dev re-evaluates modules on reload. */
export function db(): Pool {
  if (!g.dockopsPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const pool = new Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 2_000, // default is to wait forever; fail fast so /readyz reports a dead DB
      statement_timeout: 5_000,
    });
    // An idle client losing its connection emits here; unhandled, it would crash the process.
    pool.on("error", (err) =>
      log.error({ err: err.message }, "postgres pool error"),
    );
    g.dockopsPool = pool;
  }
  return g.dockopsPool;
}

/** Runs fn in a transaction: commit if it resolves, roll back if it throws. */
export async function tx<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db().connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {}); // the original error matters more than a failed rollback
    throw err;
  } finally {
    client.release();
  }
}

/** Keyset pagination: callers fetch limit + 1 rows; the extra row only tells whether another page exists. */
export function page<T extends { id: number }>(rows: T[], limit: number) {
  const more = rows.length > limit;
  const data = more ? rows.slice(0, limit) : rows;
  return { data, next_after: more ? data[data.length - 1].id : null };
}
