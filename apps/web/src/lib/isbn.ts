/** ISBN-13: 978/979 prefix, digits weighted 1,3,1,3,... sum to a multiple of 10. Same rule as isbn13_valid() in SQL. */
export function isIsbn13(value: string): boolean {
  if (!/^97[89]\d{10}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(value[i]) * (i % 2 ? 3 : 1);
  return sum % 10 === 0;
}
