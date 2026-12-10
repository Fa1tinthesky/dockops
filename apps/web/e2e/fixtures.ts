import { test as base, expect } from "@playwright/test";
import { Pool } from "pg";

// The database start-server.sh created; tests read it to check what the screens claim.
const url = (process.env.DATABASE_URL ?? "").replace(
  /\/[^/]*$/,
  "/dockops_e2e",
);

type Fixtures = { db: Pool };

/**
 * Every test is keyboard only: a listener counts mouse presses in the page, and a test that saw one fails.
 * The tests never click, so this guards against one starting to. (The fixture callback is named provide,
 * not use: ESLint would take use for a React hook.)
 */
export const test = base.extend<Fixtures>({
  db: async ({}, provide) => {
    const pool = new Pool({ connectionString: url, max: 2 });
    await provide(pool);
    await pool.end();
  },
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      const w = window as unknown as { mousePresses: number };
      w.mousePresses = 0;
      addEventListener("mousedown", () => w.mousePresses++, true);
    });
    await provide(page);
    const presses = await page.evaluate(
      () => (window as unknown as { mousePresses: number }).mousePresses,
    );
    expect(presses, "mouse presses during a keyboard-only test").toBe(0);
  },
});

export { expect };
