import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, params } from "@/../test/http";
import { db } from "@/lib/db";
import { GET } from "./route";

const lookup = (isbn: string) =>
  GET(get(`/api/v1/isbn/${isbn}`), params({ isbn }));
const record = {
  title: "Neuromancer",
  authors: [{ name: "William Gibson" }],
  publish_date: "1984",
};
const answer = (isbn: string, rec: object | null) =>
  Response.json(rec ? { [`ISBN:${isbn}`]: rec } : {});

let openLibrary: ReturnType<typeof vi.fn>;
beforeEach(() => {
  openLibrary = vi.fn();
  vi.stubGlobal("fetch", openLibrary); // never call the real Open Library from tests
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/v1/isbn/{isbn}", () => {
  it("fetches once, then answers from the cache", async () => {
    const isbn = "9780441569595";
    openLibrary.mockResolvedValue(answer(isbn, record));
    const first = await lookup(isbn);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({
      isbn,
      title: "Neuromancer",
      authors: ["William Gibson"],
    });

    const second = await lookup(isbn);
    expect(second.status).toBe(200);
    expect(openLibrary).toHaveBeenCalledTimes(1);
    expect(String(openLibrary.mock.calls[0][0])).toBe(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    );
  });

  it("normalizes ISBN-10 and hyphens before looking up", async () => {
    openLibrary.mockResolvedValue(
      answer("9780306406157", { title: "Data structures" }),
    );
    const res = await lookup("0-306-40615-2");
    expect(res.status).toBe(200);
    expect((await res.json()).isbn).toBe("9780306406157");
  });

  it("caches 'not found' too, so a wrong scan does not hit Open Library again", async () => {
    const isbn = "9798498744490";
    openLibrary.mockResolvedValue(answer(isbn, null));
    expect((await lookup(isbn)).status).toBe(404);
    expect((await lookup(isbn)).status).toBe(404);
    expect(openLibrary).toHaveBeenCalledTimes(1);
  });

  it("asks again once a cached 'not found' is a day old", async () => {
    const isbn = "9781473226814";
    openLibrary
      .mockResolvedValueOnce(answer(isbn, null))
      .mockResolvedValueOnce(answer(isbn, record));
    expect((await lookup(isbn)).status).toBe(404);
    await db().query(
      "update isbn_lookups set fetched_at = now() - interval '25 hours' where isbn = $1",
      [isbn],
    );
    expect((await lookup(isbn)).status).toBe(200);
  });

  it("504s when Open Library times out or errors, and caches nothing", async () => {
    const isbn = "9781491903117";
    openLibrary.mockRejectedValueOnce(
      new DOMException("timed out", "TimeoutError"),
    );
    expect((await lookup(isbn)).status).toBe(504);
    openLibrary.mockResolvedValueOnce(
      new Response("<html>502 Bad Gateway</html>", { status: 502 }),
    );
    expect((await lookup(isbn)).status).toBe(504);
    openLibrary.mockResolvedValueOnce(
      new Response("<html>maintenance</html>", { status: 200 }),
    );
    expect((await lookup(isbn)).status).toBe(504);
    const { rows } = await db().query(
      "select 1 from isbn_lookups where isbn = $1",
      [isbn],
    );
    expect(rows).toHaveLength(0);
  });

  it("retries once after a connection reset, but not after a timeout", async () => {
    const isbn = "9780553104073";
    openLibrary
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(answer(isbn, record));
    expect((await lookup(isbn)).status).toBe(200);
    expect(openLibrary).toHaveBeenCalledTimes(2);

    const slow = "9780606297738";
    openLibrary.mockClear();
    openLibrary.mockRejectedValueOnce(
      new DOMException("timed out", "TimeoutError"),
    );
    expect((await lookup(slow)).status).toBe(504);
    expect(openLibrary).toHaveBeenCalledTimes(1);
  });

  it("serves an expired answer when Open Library is down", async () => {
    const isbn = "9780136083252";
    openLibrary.mockResolvedValueOnce(answer(isbn, { title: "Clean Code" }));
    await lookup(isbn);
    await db().query(
      "update isbn_lookups set fetched_at = now() - interval '60 days' where isbn = $1",
      [isbn],
    );
    openLibrary.mockRejectedValue(new TypeError("fetch failed")); // reset, and reset again on the retry
    const res = await lookup(isbn);
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe("Clean Code");
  });

  it("422s input that is not an ISBN, without calling Open Library", async () => {
    for (const bad of ["hello", "9780441569596", "123"]) {
      expect((await lookup(bad)).status, bad).toBe(422);
    }
    expect(openLibrary).not.toHaveBeenCalled();
  });
});
