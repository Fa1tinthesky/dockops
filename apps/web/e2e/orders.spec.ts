import { expect, test } from "./fixtures";

test("Enter moves the selected order one step forward", async ({
  page,
  db,
}) => {
  await page.goto("/orders?status=received");
  const row = page.locator("[data-row]:focus");
  await expect(row).toBeVisible(); // focus follows the selection, starting on the first order
  const id = Number((await row.innerText()).match(/\d{5}/)?.[0]);
  expect(id).toBeGreaterThan(0);

  await page.keyboard.press("Enter");
  await expect
    .poll(
      async () =>
        (await db.query("select status from orders where id = $1", [id]))
          .rows[0].status,
    )
    .toBe("listed");
});
