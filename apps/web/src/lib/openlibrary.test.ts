import { describe, expect, it } from "vitest";
import { toBookInfo } from "./openlibrary";

// Trimmed from a real Books API (jscmd=data) response.
const record = {
  title: "Neuromancer",
  authors: [
    { url: "https://openlibrary.org/authors/OL27349A", name: "William Gibson" },
  ],
  publish_date: "1984",
  cover: { medium: "https://covers.openlibrary.org/b/id/12345-M.jpg" },
};

describe("toBookInfo", () => {
  it("maps an Open Library record", () => {
    expect(toBookInfo("9780441569595", record)).toEqual({
      isbn: "9780441569595",
      title: "Neuromancer",
      authors: ["William Gibson"],
      publish_date: "1984",
      cover_url: "https://covers.openlibrary.org/b/id/12345-M.jpg",
    });
  });

  it("joins a subtitle and copes with missing fields", () => {
    expect(
      toBookInfo("9780441569595", {
        title: "Cosmos",
        subtitle: "A personal voyage",
      }),
    ).toMatchObject({
      title: "Cosmos: A personal voyage",
      authors: [],
      publish_date: null,
      cover_url: null,
    });
    expect(toBookInfo("9780441569595", {}).title).toBe("Untitled");
  });

  it("drops cover URLs that are not on Open Library's cover host", () => {
    for (const medium of [
      "https://evil.example/x.jpg",
      "javascript:alert(1)",
      "http://covers.openlibrary.org/b/id/1-M.jpg",
    ]) {
      expect(
        toBookInfo("9780441569595", { ...record, cover: { medium } }).cover_url,
        medium,
      ).toBeNull();
    }
  });
});
