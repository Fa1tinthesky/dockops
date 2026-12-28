import type { Pool } from "pg";
import { expect, test } from "./fixtures";

// Proposals are written straight into the database, as the agent would: no Gemini call in these tests.
async function propose(db: Pool, orderId: number, reason: string) {
  await db.query(
    `insert into agent_audit (actor, tool, input, status) values ('agent', 'propose_exception', $1, 'proposed')`,
    [{ order_id: orderId, to: "exception", reason }],
  );
}

const shippedOrders = async (db: Pool, n: number) =>
  (
    await db.query<{ id: string }>(
      "select id from orders where status = 'shipped' order by id limit $1",
      [n],
    )
  ).rows.map((r) => Number(r.id));

const status = async (db: Pool, id: number) =>
  (await db.query("select status from orders where id = $1", [id])).rows[0]
    .status;

test("A approves a proposal, R then R rejects one", async ({ page, db }) => {
  const [first, second] = await shippedOrders(db, 2);
  await propose(db, first, "No carrier scan for 3 days.");
  await propose(db, second, "Address unknown at the depot.");

  await page.goto("/agent");
  await expect(
    page.getByRole("heading", { name: `Decide on order ${first}` }),
  ).toBeVisible(); // oldest proposal first

  await page.keyboard.press("a");
  await expect.poll(() => status(db, first)).toBe("exception");

  await expect(
    page.getByRole("heading", { name: `Decide on order ${second}` }),
  ).toBeVisible();
  await page.keyboard.press("r");
  await expect(
    page.getByText(`Reject the proposal for order ${second}?`),
  ).toBeVisible();
  await page.keyboard.press("r");
  await expect
    .poll(
      async () =>
        (
          await db.query(
            "select status from agent_audit where input ->> 'order_id' = $1 order by id desc limit 1",
            [String(second)],
          )
        ).rows[0].status,
    )
    .toBe("rejected");
  expect(await status(db, second)).toBe("shipped"); // rejecting changes nothing on the order
});
