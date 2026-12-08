"use client";

import { drawingSVG, ean13 } from "bwip-js/browser";
import { useMemo } from "react";
import { describeShelf, formatCzk, gradeLabel, isShelf } from "@/lib/intake";

type CopyCardProps = {
  isbn: string | null;
  title: string;
  authors: string;
  year: string | null;
  coverUrl: string | null;
  grade: number | null;
  shelf: string;
  priceCents: number | null;
  manual: boolean; // pressed N: a book printed without an ISBN
};

/**
 * The copy as it will exist in stock, filling in field by field while the operator works.
 * Looking at it is how a wrong Open Library match gets caught before saving.
 */
export function CopyCard({
  isbn,
  title,
  authors,
  year,
  coverUrl,
  grade,
  shelf,
  priceCents,
  manual,
}: CopyCardProps) {
  const shelfOk = isShelf(shelf);
  return (
    <section
      aria-labelledby="copy-card-heading"
      className="border-3 border-ink bg-white"
    >
      <h2 id="copy-card-heading" className="sr-only">
        Copy card
      </h2>
      <div
        data-surface="dark"
        className="flex items-center justify-between gap-4 bg-ink px-4 py-3 text-white md:px-6 md:py-4"
      >
        <p className="font-mono text-3xl leading-none font-bold tabular-nums md:text-6xl">
          {shelfOk ? (
            shelf
          ) : (
            <span className="font-sans text-muted">No shelf</span>
          )}
        </p>
        <p className="text-right text-sm font-semibold md:text-base">
          {describeShelf(shelf) ?? (
            <span className="text-muted">
              Shelf code, like <span className="font-mono">B-07-3</span>
            </span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-[4.5rem_1fr] gap-4 p-4 md:grid-cols-[9.5rem_1fr] md:gap-6 md:p-6">
        <Cover url={coverUrl} title={title} />
        <div className="min-w-0">
          <p className="text-2xl leading-tight font-bold text-balance break-words md:text-[2.5rem]">
            {title || "—"}
          </p>
          <p className="mt-1 text-lg font-semibold md:text-xl">
            {[authors || "—", year].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-3 text-lg md:mt-5 md:text-xl">
            Grade{" "}
            {grade ? (
              <>
                <span className="font-mono font-bold">{grade}</span>{" "}
                {gradeLabel(grade)}
              </>
            ) : (
              <>
                <span className="font-mono font-bold">—</span>
                <span className="hidden md:inline">
                  , press <span className="font-mono">1</span> to{" "}
                  <span className="font-mono">4</span>
                </span>
              </>
            )}
          </p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums [word-spacing:-0.3em] md:mt-2 md:text-5xl">
            {priceCents === null ? "— Kč" : formatCzk(priceCents)}
          </p>
        </div>
      </div>

      <div className="hidden px-6 pb-5 md:block">
        {isbn ? (
          <>
            <Barcode isbn={isbn} />
            <p className="mt-1 font-mono tabular-nums">{isbn}</p>
          </>
        ) : manual ? (
          <p className="border-t-2 border-ink pt-3 font-semibold">
            No ISBN: book entered by hand
          </p>
        ) : null}
      </div>
    </section>
  );
}

function Cover({ url, title }: { url: string | null; title: string }) {
  if (url) {
    return (
      // Plain img on purpose: the operator's browser loads the cover straight from Open Library (agreed in step 4),
      // so our server never proxies third-party images. no-referrer keeps our URL out of their logs.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={`Cover of ${title}`}
        referrerPolicy="no-referrer"
        width={152}
        height={228}
        className="aspect-[2/3] w-full border border-ink object-cover"
      />
    );
  }
  return (
    <div className="flex aspect-[2/3] w-full flex-col justify-between bg-well p-2 text-ink md:p-3">
      <span className="line-clamp-4 text-xs leading-tight font-bold break-words md:text-base">
        {title}
      </span>
      <span className="text-xs font-semibold">No cover</span>
    </div>
  );
}

function Barcode({ isbn }: { isbn: string }) {
  // A real EAN-13 of the ISBN (the symbol printed on the book), drawn by bwip-js from validated digits only.
  const svg = useMemo(() => {
    // Only ever 13 digits reach the SVG generator, so its output can contain no markup we did not expect.
    if (!/^\d{13}$/.test(isbn)) return null;
    try {
      return ean13(
        { bcid: "ean13", text: isbn, height: 14, includetext: false },
        drawingSVG(),
      );
    } catch {
      return null;
    }
  }, [isbn]);
  if (!svg) return null;
  return (
    <div
      aria-hidden="true"
      className="h-16 [&>svg]:h-full [&>svg]:w-auto"
      // Safe: bwip-js output for a string checked above to be 13 digits; no user markup reaches it.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
