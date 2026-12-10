import { expect, test } from "./fixtures";

// PRODUCT.md: "scan-to-saved in under 3 seconds with zero mouse". Open Library is stubbed, so the time is
// ours alone: page, API and database. The real lookup adds whatever Open Library takes on the day.
test("scan to saved in under 3 seconds, keyboard only", async ({
  page,
  db,
}) => {
  await page.route("**/api/v1/isbn/*", (route) =>
    route.fulfill({
      json: {
        isbn: "9780140449136",
        title: "Crime and Punishment",
        authors: ["Fyodor Dostoyevsky"],
        publish_date: "2003",
        cover_url: null,
      },
    }),
  );
  await page.goto("/intake");
  await expect(page.locator("#isbn")).toBeFocused();

  const started = Date.now();
  await page.keyboard.type("9780140449136", { delay: 5 }); // a USB scanner types at about this speed
  await page.keyboard.press("Enter");
  await expect(page.locator("#title")).toHaveValue("Crime and Punishment");
  await page.keyboard.press("3"); // grade: good
  await expect(page.locator("#shelf")).toBeFocused(); // no shelf yet in this browser
  await page.keyboard.type("B-07-3");
  await page.keyboard.press("Tab");
  await expect(page.locator("#price")).toBeFocused();
  await page.keyboard.type("120");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Scan the next book")).toBeVisible();
  const ms = Date.now() - started;

  test
    .info()
    .annotations.push({ type: "scan to saved", description: `${ms} ms` });
  console.log(`scan to saved: ${ms} ms`);
  expect(ms).toBeLessThan(3000);

  const { rows } = await db.query(
    "select condition, shelf, price_cents from items where isbn = $1 order by id desc limit 1",
    ["9780140449136"],
  );
  expect(rows[0]).toEqual({
    condition: 3,
    shelf: "B-07-3",
    price_cents: 12000,
  });
  await expect(page.locator("#isbn")).toBeFocused(); // ready for the next book without touching anything
});
