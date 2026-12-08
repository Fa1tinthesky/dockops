// Pure helpers for the intake screen; the API validates again, these only give fast feedback while typing.

import type { BookInfo, Item } from "@/lib/api/schemas";

export const GRADES = [
  { value: 1, label: "Like new" },
  { value: 2, label: "Very good" },
  { value: 3, label: "Good" },
  { value: 4, label: "Acceptable" },
] as const;

export type Grade = (typeof GRADES)[number]["value"];

export const gradeLabel = (g: number) =>
  GRADES.find((x) => x.value === g)?.label ?? "";

/** "249", "249,50", "249.5", "1 249" (Czech or English decimal mark) to haléře; null if not a price. */
export function parsePriceCzk(input: string): number | null {
  const s = input.replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

const czk = (fraction: number) =>
  new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency: "CZK",
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  });

/** 24900 -> "249 Kč", 24950 -> "249,50 Kč" (Czech format, as the shop prices). */
export function formatCzk(cents: number): string {
  return czk(cents % 100 === 0 ? 0 : 2).format(cents / 100);
}

export const normalizeShelf = (s: string) => s.trim().toUpperCase();
export const isShelf = (s: string) => /^[A-Z]-\d{2}-\d$/.test(s);

/** "B-07-3" -> "Aisle B · bay 07 · level 3", the words a new team member needs to find it. */
export function describeShelf(shelf: string): string | null {
  if (!isShelf(shelf)) return null;
  const [aisle, bay, level] = shelf.split("-");
  return `Aisle ${aisle} · bay ${bay} · level ${level}`;
}

/** True when a key press belongs to a text field, so single-letter shortcuts must not fire. */
export function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (
    el.isContentEditable ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  )
    return true;
  return (
    el instanceof HTMLInputElement &&
    !["radio", "checkbox", "button", "submit"].includes(el.type)
  );
}

export type Lookup =
  | { state: "idle" }
  | { state: "invalid"; input: string }
  | { state: "loading"; isbn: string }
  | { state: "found"; isbn: string; book: BookInfo }
  | { state: "unknown"; isbn: string } // Open Library does not know it
  | { state: "offline"; isbn: string } // Open Library did not answer
  | { state: "manual" }; // a book printed before ISBNs

/** A copy saved in this browser tab, as the session list shows it. */
export type Copy = Pick<
  Item,
  "id" | "isbn" | "title" | "condition" | "shelf" | "price_cents"
> & { withdrawn?: boolean };

/** What the last action left to report. An error remembers the form it was raised for. */
export type Notice =
  | { kind: "saved"; copy: Copy }
  | { kind: "withdrawn"; copy: Copy }
  | { kind: "error"; message: string; form: string }
  | null;

const isCopy = (c: unknown): c is Copy => {
  const x = c as Record<string, unknown> | null;
  return (
    Number.isInteger(x?.id) &&
    typeof x?.title === "string" &&
    typeof x.shelf === "string" &&
    Number.isInteger(x.condition) &&
    Number.isInteger(x.price_cents) &&
    (x.isbn === null || typeof x.isbn === "string")
  );
};

/** The session list from sessionStorage; anything that is not a list of copies starts the session empty. */
export function parseSession(raw: string | null): Copy[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) && value.every(isCopy) ? value : [];
  } catch {
    return [];
  }
}

/** A fresh Idempotency-Key. getRandomValues, unlike randomUUID, also works on plain http from another machine. */
export const newIdempotencyKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

/** Sign text: plain strings, with codes marked so the screen can set them in mono. */
export type SignPart = string | { code: string };
export type Sign = {
  icon: "arrow" | "alert";
  message: string;
  detail: SignPart[];
};

const code = (c: string | number) => ({ code: String(c) });

/**
 * The sign band's next action for the intake form, in priority order. Pure, so every message is unit-tested.
 * The detail never echoes what is being typed: the band is a live region, and the copy card shows the values.
 */
export function nextSign(s: {
  confirming: Copy | null; // the first Ctrl Z was pressed for this copy
  notice: Notice;
  form: string; // the form's current values, to tell a stale error from a live one
  lookup: Lookup;
  title: string;
  grade: number | null;
  shelf: string; // normalized
  priceCents: number | null;
}): Sign {
  const { lookup, notice } = s;
  if (s.confirming) {
    return {
      icon: "alert",
      message: `Withdraw copy ${s.confirming.id}?`,
      detail: [
        `${s.confirming.title}. Press `,
        code("Ctrl Z"),
        " again to withdraw it, ",
        code("Esc"),
        " to keep it.",
      ],
    };
  }
  // An error stays up until the operator changes something; then the band goes back to guiding.
  if (notice?.kind === "error" && notice.form === s.form) {
    return { icon: "alert", message: "Not saved", detail: [notice.message] };
  }
  if (lookup.state === "loading") {
    return s.grade
      ? {
          icon: "arrow",
          message: "Looking it up",
          detail: ["Asking Open Library about ", code(lookup.isbn), "."],
        }
      : {
          icon: "arrow",
          message: "Grade it: press 1 to 4",
          detail: [
            "Looking up ",
            code(lookup.isbn),
            " in Open Library meanwhile.",
          ],
        };
  }
  if (lookup.state === "invalid") {
    return {
      icon: "alert",
      message: "That is not an ISBN",
      detail: [
        "Scan it again, or press ",
        code("N"),
        " for a book without one.",
      ],
    };
  }
  if (lookup.state === "idle" && !s.title) {
    if (notice?.kind === "saved") {
      return {
        icon: "arrow",
        message: "Scan the next book",
        detail: [
          "Saved copy ",
          code(notice.copy.id),
          " to ",
          code(notice.copy.shelf),
          ". ",
          code("Ctrl Z"),
          " withdraws it.",
        ],
      };
    }
    if (notice?.kind === "withdrawn") {
      return {
        icon: "arrow",
        message: "Scan the next book",
        detail: ["Copy ", code(notice.copy.id), " withdrawn."],
      };
    }
    return {
      icon: "arrow",
      message: "Scan a book",
      detail: [
        "Or type the ISBN and press ",
        code("Enter"),
        ". No ISBN? Press ",
        code("N"),
        ".",
      ],
    };
  }
  if (!s.title.trim()) {
    const why =
      lookup.state === "unknown"
        ? "Open Library does not know this ISBN."
        : lookup.state === "offline"
          ? "Open Library is not answering right now."
          : lookup.state === "manual"
            ? "A book without an ISBN."
            : "Then grade, shelf and price.";
    return {
      icon: "arrow",
      message: "Type the title and author",
      detail: [why],
    };
  }
  if (!s.grade) {
    return {
      icon: "arrow",
      message: "Grade it: press 1 to 4",
      detail:
        lookup.state === "found"
          ? [
              "Found in Open Library. Check the copy card: wrong book? Press ",
              code("Esc"),
              ".",
            ]
          : ["Then shelf and price."],
    };
  }
  if (!isShelf(s.shelf)) {
    return {
      icon: "arrow",
      message: "Shelf, then price",
      detail: ["Shelf codes look like ", code("B-07-3"), "."],
    };
  }
  if (s.priceCents === null) {
    return {
      icon: "arrow",
      message: "Price, then Enter",
      detail: ["Shelving on ", code(s.shelf), "."],
    };
  }
  return {
    icon: "arrow",
    message: "Press Enter to save",
    detail: ["Check the copy card first: it is what goes into stock."],
  };
}

/**
 * Tells a USB barcode scanner from a person. A scanner "types" the whole code a few ms per key and ends with
 * Enter; nobody types 10+ keys under 50 ms apart. Feed it every keydown (key name and event time in ms).
 * `fast` means this key came at scanner speed; `scan` is the code when a scan just ended with Enter.
 */
export function scanDetector(gapMs = 50, minLength = 10) {
  let chars = "";
  let last = -Infinity;
  return (
    key: string,
    time: number,
  ): { fast: boolean; scan: string | null } => {
    const fast = time - last <= gapMs;
    last = time;
    if (key === "Shift") return { fast, scan: null }; // scanners press Shift for an ISBN-10 "X"
    if (key === "Enter") {
      const scan = fast && chars.length >= minLength ? chars : null;
      chars = "";
      return { fast, scan };
    }
    chars = key.length === 1 ? (fast ? chars + key : key) : "";
    return { fast, scan: null };
  };
}
