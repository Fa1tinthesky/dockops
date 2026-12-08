/** ISBN-13: 978/979 prefix, digits weighted 1,3,1,3,... sum to a multiple of 10. Same rule as isbn13_valid() in SQL. */
export function isIsbn13(value: string): boolean {
  if (!/^97[89]\d{10}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(value[i]) * (i % 2 ? 3 : 1);
  return sum % 10 === 0;
}

/** ISBN-10: digits weighted 10 down to 1 sum to a multiple of 11; the last character may be X (10). */
function isIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++)
    sum += (value[i] === "X" ? 10 : Number(value[i])) * (10 - i);
  return sum % 11 === 0;
}

/**
 * What a scanner or a person typed, as an ISBN-13, or null if it is not an ISBN.
 * Accepts hyphens and spaces, old ISBN-10s (books before 2007), and the 2- or 5-digit add-on
 * some scanners append from the price barcode next to the ISBN.
 */
export function toIsbn13(input: string): string | null {
  let s = input.replace(/[\s-]/g, "").toUpperCase();
  if (/^97[89]\d{12}$|^97[89]\d{15}$/.test(s)) s = s.slice(0, 13);
  if (isIsbn10(s)) {
    const body = `978${s.slice(0, 9)}`;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 ? 3 : 1);
    return body + ((10 - (sum % 10)) % 10);
  }
  return isIsbn13(s) ? s : null;
}
