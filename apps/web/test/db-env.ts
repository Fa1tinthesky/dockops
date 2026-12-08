import { afterAll, inject } from "vitest";

process.env.DATABASE_URL = inject("databaseUrl");

// Close the pool after each file; otherwise its idle connections keep the worker alive.
afterAll(async () => {
  const g = globalThis as { dockopsPool?: { end(): Promise<void> } };
  await g.dockopsPool?.end();
  g.dockopsPool = undefined;
});
