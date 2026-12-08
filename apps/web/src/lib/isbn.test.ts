import { describe, expect, it } from "vitest";
import { isIsbn13, toIsbn13 } from "./isbn";

describe("isIsbn13", () => {
  it.each(["9780306406157", "9798498744490", "9780132119177"])(
    "accepts %s",
    (isbn) => {
      expect(isIsbn13(isbn)).toBe(true);
    },
  );

  it.each([
    ["9780306406158", "wrong check digit"],
    ["978030640615", "12 digits"],
    ["9770306406157", "not a book prefix"],
    ["978-0306406157", "hyphenated"],
    ["0306406152", "ISBN-10"],
  ])("rejects %s (%s)", (isbn) => {
    expect(isIsbn13(isbn)).toBe(false);
  });
});

describe("toIsbn13", () => {
  it.each([
    ["9780306406157", "9780306406157", "already ISBN-13"],
    ["978-0-306-40615-7", "9780306406157", "hyphenated"],
    [" 978 0306 406157 ", "9780306406157", "spaces"],
    ["0306406152", "9780306406157", "ISBN-10"],
    ["0-306-40615-2", "9780306406157", "hyphenated ISBN-10"],
    ["080442957X", "9780804429573", "ISBN-10 with X check digit"],
    ["080442957x", "9780804429573", "lower-case x"],
    ["978030640615751999", "9780306406157", "5-digit price add-on"],
    ["978030640615712", "9780306406157", "2-digit add-on"],
  ])("%s -> %s (%s)", (input, expected) => {
    expect(toIsbn13(input)).toBe(expected);
  });

  // Wrong check digits, too short, and 14 digits (no barcode add-on has 1 digit).
  it.each([
    "9780306406158",
    "0306406153",
    "hello",
    "",
    "978030640615",
    "97803064061575",
  ])("rejects %s", (input) => {
    expect(toIsbn13(input)).toBeNull();
  });
});
