import { describe, expect, it } from "vitest";
import {
  type Copy,
  type Lookup,
  describeShelf,
  formatCzk,
  newIdempotencyKey,
  nextSign,
  parsePriceCzk,
  parseSession,
  scanDetector,
  type SignPart,
} from "./intake";

describe("parsePriceCzk", () => {
  it.each([
    ["249", 24900],
    ["249,50", 24950],
    ["249.5", 24950],
    ["1 249", 124900],
    [" 0 ", 0],
  ])("%s -> %i haléřů", (input, cents) => {
    expect(parsePriceCzk(input)).toBe(cents);
  });

  it.each(["", "abc", "-5", "249,505", "1e3", "12,", "1234567"])(
    "rejects %s",
    (input) => {
      expect(parsePriceCzk(input)).toBeNull();
    },
  );
});

describe("formatCzk", () => {
  it("prints whole crowns without decimals and others with two, in Czech format", () => {
    // Intl uses a no-break space before Kč; compare with plain spaces.
    expect(formatCzk(24900).replace(/\s/g, " ")).toBe("249 Kč");
    expect(formatCzk(24950).replace(/\s/g, " ")).toBe("249,50 Kč");
    expect(formatCzk(124900).replace(/\s/g, " ")).toBe("1 249 Kč");
  });
});

describe("describeShelf", () => {
  it("spells out aisle, bay and level", () => {
    expect(describeShelf("B-07-3")).toBe("Aisle B · bay 07 · level 3");
    expect(describeShelf("b-7-3")).toBeNull();
  });
});

const copy: Copy = {
  id: 193,
  isbn: "9780441569595",
  title: "Neuromancer",
  condition: 2,
  shelf: "B-07-3",
  price_cents: 24900,
};

describe("parseSession", () => {
  it("reads back a saved session", () => {
    expect(
      parseSession(
        JSON.stringify([
          copy,
          { ...copy, id: 194, isbn: null, withdrawn: true },
        ]),
      ),
    ).toHaveLength(2);
  });

  it.each([
    null,
    "",
    "not json",
    "{}",
    "[1]",
    JSON.stringify([{ ...copy, id: "193" }]),
  ])("starts empty from %j instead of crashing", (raw) => {
    expect(parseSession(raw)).toEqual([]);
  });
});

describe("newIdempotencyKey", () => {
  it("is 32 hex characters and different every time", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});

describe("nextSign", () => {
  const text = (parts: SignPart[]) =>
    parts.map((p) => (typeof p === "string" ? p : p.code)).join("");
  const base: Parameters<typeof nextSign>[0] = {
    confirming: null,
    notice: null,
    form: "f1",
    lookup: { state: "idle" },
    title: "",
    grade: null,
    shelf: "",
    priceCents: null,
  };
  const found: Lookup = {
    state: "found",
    isbn: copy.isbn!,
    book: {
      isbn: copy.isbn!,
      title: "Neuromancer",
      authors: ["William Gibson"],
      publish_date: "1984",
      cover_url: null,
    },
  };

  it("walks a found book through grade, shelf, price and save", () => {
    const steps = [
      { lookup: { state: "loading", isbn: copy.isbn! } as const },
      { lookup: found, title: "Neuromancer" },
      { lookup: found, title: "Neuromancer", grade: 2 },
      { lookup: found, title: "Neuromancer", grade: 2, shelf: "B-07-3" },
      {
        lookup: found,
        title: "Neuromancer",
        grade: 2,
        shelf: "B-07-3",
        priceCents: 24900,
      },
    ].map((s) => nextSign({ ...base, ...s }).message);
    expect(steps).toEqual([
      "Grade it: press 1 to 4",
      "Grade it: press 1 to 4",
      "Shelf, then price",
      "Price, then Enter",
      "Press Enter to save",
    ]);
  });

  it("does not echo typed values in the live region", () => {
    const sign = nextSign({
      ...base,
      lookup: found,
      title: "Neuromancer",
      grade: 2,
      shelf: "B-07-3",
      priceCents: 24900,
    });
    expect(text(sign.detail)).not.toMatch(/Neuromancer|249/);
  });

  it("marks codes for mono", () => {
    const sign = nextSign({ ...base, notice: { kind: "saved", copy } });
    expect(sign.message).toBe("Scan the next book");
    expect(sign.detail).toContainEqual({ code: "193" });
    expect(text(sign.detail)).toBe(
      "Saved copy 193 to B-07-3. Ctrl Z withdraws it.",
    );
  });

  it("shows an error until the form changes, then guides again", () => {
    const notice = {
      kind: "error",
      message: "price_cents: too big",
      form: "f1",
    } as const;
    const filled = {
      lookup: found,
      title: "Neuromancer",
      grade: 2,
      shelf: "B-07-3",
      priceCents: 24900,
    };
    expect(nextSign({ ...base, ...filled, notice }).message).toBe("Not saved");
    expect(nextSign({ ...base, ...filled, notice, form: "f2" }).message).toBe(
      "Press Enter to save",
    );
  });

  it("puts a withdraw question above everything else", () => {
    const sign = nextSign({
      ...base,
      confirming: copy,
      notice: { kind: "error", message: "x", form: "f1" },
    });
    expect(sign).toMatchObject({
      icon: "alert",
      message: "Withdraw copy 193?",
    });
  });

  it.each([
    ["unknown", "Open Library does not know this ISBN."],
    ["offline", "Open Library is not answering right now."],
  ] as const)("asks for the title when Open Library is %s", (state, why) => {
    const sign = nextSign({ ...base, lookup: { state, isbn: copy.isbn! } });
    expect(sign.message).toBe("Type the title and author");
    expect(text(sign.detail)).toBe(why);
  });

  it("says when the scan is not an ISBN", () => {
    const sign = nextSign({
      ...base,
      lookup: { state: "invalid", input: "12345" },
    });
    expect(sign).toMatchObject({
      icon: "alert",
      message: "That is not an ISBN",
    });
  });
});

describe("scanDetector", () => {
  // Feeds keys at a fixed interval (ms) and returns the last result.
  const feed = (keys: string[], every: number, start = 1000) => {
    const key = scanDetector();
    return keys.map((k, i) => key(k, start + i * every)).at(-1)!;
  };
  const scan = [..."9780441569595", "Enter"];

  it("reads a scanner burst ending in Enter as a scan", () => {
    expect(feed(scan, 8)).toEqual({ fast: true, scan: "9780441569595" });
  });

  it("keeps the X of an ISBN-10 typed with Shift", () => {
    expect(feed([..."080442957", "Shift", "X", "Enter"], 8).scan).toBe(
      "080442957X",
    );
  });

  it("never mistakes a person typing for a scan", () => {
    expect(feed(scan, 120)).toEqual({ fast: false, scan: null });
  });

  it("ignores a short burst, such as a held key, and a fast Enter after slow typing", () => {
    expect(feed([..."1111", "Enter"], 30).scan).toBeNull();
    const key = scanDetector();
    [..."9780441569595"].forEach((k, i) => key(k, 1000 + i * 120));
    expect(key("Enter", 1000 + 12 * 120 + 10).scan).toBeNull();
  });

  it("marks every key after the first in a burst as fast, so they skip shortcuts", () => {
    const key = scanDetector();
    expect(key("9", 1000).fast).toBe(false); // the first key cannot be told apart; a book barcode starts with 9
    expect(key("7", 1008).fast).toBe(true);
    expect(key("4", 1016).fast).toBe(true);
  });
});
