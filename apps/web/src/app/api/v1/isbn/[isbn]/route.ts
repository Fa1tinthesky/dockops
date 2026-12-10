import { ApiError, route } from "@/lib/api/http";
import { toIsbn13 } from "@/lib/isbn";
import { lookupIsbn, OpenLibraryUnavailable } from "@/lib/openlibrary";
import { log } from "@/lib/log";
import { lookupDuration, lookups } from "@/lib/metrics";

export const GET = route(
  async (_req, ctx: RouteContext<"/api/v1/isbn/[isbn]">) => {
    const raw = decodeURIComponent((await ctx.params).isbn);
    const isbn = toIsbn13(raw);
    if (!isbn)
      throw new ApiError(422, "Not an ISBN", {
        detail: `${raw.slice(0, 40)} is not a valid ISBN-13 or ISBN-10`,
      });
    const stop = lookupDuration.startTimer();
    try {
      const book = await lookupIsbn(isbn);
      stop();
      lookups.inc({ result: book ? "found" : "not_found" });
      if (!book)
        throw new ApiError(404, "ISBN not in Open Library", {
          detail: "enter title and author by hand",
          isbn,
        });
      return Response.json(book);
    } catch (err) {
      if (err instanceof OpenLibraryUnavailable) {
        lookups.inc({ result: "unavailable" });
        log.warn({ isbn, err: err.message }, "open library lookup failed");
        throw new ApiError(504, "Open Library unavailable", {
          detail: "enter title and author by hand",
          isbn,
        });
      }
      throw err;
    }
  },
);
