// Pure helpers for the intake screen; the API validates again, these only give fast feedback while typing.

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
