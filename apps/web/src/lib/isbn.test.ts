import { describe, expect, it } from "vitest";
import { isIsbn13 } from "./isbn";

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
