import type { BookInfo } from "@/lib/api/schemas";
import { db } from "@/lib/db";

/** The fields we use from an Open Library Books API record (jscmd=data). */
interface OpenLibraryRecord {
  title?: string;
  subtitle?: string;
  authors?: { name?: string }[];
  publish_date?: string;
  cover?: { medium?: string };
}

const FOUND_TTL_MS = 30 * 24 * 3600 * 1000; // book metadata rarely changes
const NOT_FOUND_TTL_MS = 24 * 3600 * 1000; // but Open Library does add books, so retry unknown ISBNs daily
// Measured ~3.4 s for an uncached Books API call (Dec 2026); the operator grades meanwhile, and past this the
// form falls back to manual entry. Cached ISBNs never wait.
const TIMEOUT_MS = 8000;

export class OpenLibraryUnavailable extends Error {}

export function toBookInfo(isbn: string, rec: OpenLibraryRecord): BookInfo {
  const cover = rec.cover?.medium;
  return {
    isbn,
    title: [rec.title, rec.subtitle].filter(Boolean).join(": ") || "Untitled",
    authors: (rec.authors ?? [])
      .map((a) => a.name?.trim())
      .filter((n): n is string => !!n),
    publish_date: rec.publish_date ?? null,
    // The URL ends up in an <img src>; accept only Open Library's own cover host, whatever the record says.
    cover_url: cover?.startsWith("https://covers.openlibrary.org/")
      ? cover
      : null,
  };
}

/** One Books API call. Null when Open Library does not know the ISBN; throws when it cannot answer. */
async function fetchRecord(isbn: string): Promise<OpenLibraryRecord | null> {
  // isbn is a validated ISBN-13, so callers cannot steer this request anywhere else (no SSRF).
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
  let body: Record<string, OpenLibraryRecord> | undefined;
  // Open Library sometimes resets connections; one retry covers that. A timeout is not retried: it would double the wait.
  for (let attempt = 1; body === undefined; attempt++) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Open Library asks clients to identify themselves; a generic name, no personal contact details.
        headers: {
          "User-Agent": "dockops/0.1 (warehouse console)",
          Accept: "application/json",
        },
      });
      if (!res.ok) throw new OpenLibraryUnavailable(`HTTP ${res.status}`);
      body = await res.json(); // inside the try: a timeout mid-body or an HTML error page is also "unavailable"
    } catch (err) {
      const reset = err instanceof TypeError; // fetch's network failure; aborts and timeouts are DOMExceptions
      if (!reset || attempt >= 2) {
        throw err instanceof OpenLibraryUnavailable
          ? err
          : new OpenLibraryUnavailable(
              err instanceof Error ? err.message : String(err),
            );
      }
    }
  }
  return body[`ISBN:${isbn}`] ?? null;
}

/**
 * Book details for an ISBN-13: from the cache while fresh, otherwise from Open Library.
 * If Open Library fails and an expired answer exists, the expired answer is better than none.
 */
export async function lookupIsbn(isbn: string): Promise<BookInfo | null> {
  const { rows } = await db().query<{
    payload: OpenLibraryRecord | null;
    fetched_at: string;
  }>("select payload, fetched_at from isbn_lookups where isbn = $1", [isbn]);
  const cached = rows[0];
  const toResult = (rec: OpenLibraryRecord | null) =>
    rec ? toBookInfo(isbn, rec) : null;
  if (cached) {
    const age = Date.now() - Date.parse(cached.fetched_at);
    if (age < (cached.payload ? FOUND_TTL_MS : NOT_FOUND_TTL_MS))
      return toResult(cached.payload);
  }

  let rec: OpenLibraryRecord | null;
  try {
    rec = await fetchRecord(isbn);
  } catch (err) {
    if (cached) return toResult(cached.payload);
    throw err;
  }
  await db().query(
    `insert into isbn_lookups (isbn, payload, fetched_at) values ($1, $2, now())
     on conflict (isbn) do update set payload = excluded.payload, fetched_at = excluded.fetched_at`,
    [isbn, rec],
  );
  return toResult(rec);
}
