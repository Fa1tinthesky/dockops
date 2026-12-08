import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { get, params, post } from "@/../test/http";
import { GET as getItem } from "./[id]/route";
import { GET as listItems, POST as createItem } from "./route";

const newItem = {
  isbn: "9780132119177",
  title: "The Pragmatic Programmer",
  authors: ["Andrew Hunt", "David Thomas"],
  condition: 2,
  shelf: "C-04-2",
  price_cents: 34900,
};

describe("items API", () => {
  it("pages through every item with keyset pagination", async () => {
    const seen: number[] = [];
    let after: number | null = null;
    do {
      const res = await listItems(
        get(`/api/v1/items?limit=50${after ? `&after=${after}` : ""}`),
        {},
      );
      const body = await res.json();
      seen.push(...body.data.map((i: { id: number }) => i.id));
      after = body.next_after;
    } while (after !== null);
    expect(seen.length).toBeGreaterThanOrEqual(180);
    expect(new Set(seen).size).toBe(seen.length);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });

  it("filters by status and searches title, author and exact ISBN", async () => {
    const sold = await (
      await listItems(get("/api/v1/items?status=sold&limit=200"), {})
    ).json();
    expect(sold.data.length).toBeGreaterThan(0);
    expect(
      sold.data.every((i: { status: string }) => i.status === "sold"),
    ).toBe(true);

    const byAuthor = await (
      await listItems(get("/api/v1/items?q=%C4%8Capek"), {})
    ).json(); // "Čapek"
    expect(byAuthor.data.length).toBeGreaterThan(0);
    expect(
      byAuthor.data.every((i: { authors: string[] }) =>
        i.authors.includes("Karel Čapek"),
      ),
    ).toBe(true);

    const byIsbn = await (
      await listItems(get("/api/v1/items?q=9780441569595"), {})
    ).json();
    expect(
      byIsbn.data.every((i: { title: string }) => i.title === "Neuromancer"),
    ).toBe(true);

    const wildcard = await (
      await listItems(get("/api/v1/items?q=%25"), {})
    ).json(); // "%" is text, not "anything"
    expect(wildcard.data).toEqual([]);
  });

  it("422s a bad query instead of guessing", async () => {
    expect((await listItems(get("/api/v1/items?status=lost"), {})).status).toBe(
      422,
    );
    expect((await listItems(get("/api/v1/items?limit=1000"), {})).status).toBe(
      422,
    );
  });

  it("creates an item and serves it back", async () => {
    const res = await createItem(post("/api/v1/items", newItem), {});
    expect(res.status).toBe(201);
    const item = await res.json();
    expect(item).toMatchObject({ ...newItem, status: "in_stock" });
    expect(res.headers.get("location")).toBe(`/api/v1/items/${item.id}`);

    const fetched = await getItem(
      get(`/api/v1/items/${item.id}`),
      params({ id: String(item.id) }),
    );
    expect(await fetched.json()).toEqual(item);
  });

  it("returns the first copy when a save is retried with the same Idempotency-Key", async () => {
    const key = randomUUID();
    const save = () =>
      createItem(
        post("/api/v1/items", newItem, { "idempotency-key": key }),
        {},
      );
    const [a, b] = await Promise.all([save(), save()]); // concurrent, as a double Enter would be
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    const [first, second] = await Promise.all([a.json(), b.json()]);
    expect(second.id).toBe(first.id);

    const retry = await save(); // later, after a lost reply
    expect(retry.status).toBe(200);
    expect((await retry.json()).id).toBe(first.id);
  });

  it("400s an empty or oversized Idempotency-Key", async () => {
    for (const key of ["", "x".repeat(201)]) {
      const res = await createItem(
        post("/api/v1/items", newItem, { "idempotency-key": key }),
        {},
      );
      expect(res.status).toBe(400);
    }
  });

  it("accepts a pre-ISBN book", async () => {
    const res = await createItem(
      post("/api/v1/items", { ...newItem, isbn: null, title: "Válka s mloky" }),
      {},
    );
    expect(res.status).toBe(201);
    expect((await res.json()).isbn).toBeNull();
  });

  it("rejects a bad checksum, grade or shelf, and fields the client may not set", async () => {
    for (const bad of [
      { ...newItem, isbn: "9780132119178" },
      { ...newItem, condition: 5 },
      { ...newItem, shelf: "shelf 3" },
      { ...newItem, status: "sold" },
    ]) {
      expect(
        (await createItem(post("/api/v1/items", bad), {})).status,
        JSON.stringify(bad),
      ).toBe(422);
    }
  });

  it("404s unknown and malformed ids", async () => {
    for (const id of ["999999", "abc"]) {
      expect(
        (await getItem(get(`/api/v1/items/${id}`), params({ id }))).status,
      ).toBe(404);
    }
  });
});
