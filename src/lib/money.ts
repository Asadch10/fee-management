/* All money is integer paisa. These are the only places rupees and paisa are converted. */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[,\s]/g, "").replace(/^rs\.?/i, "");
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
}
export function formatAmount(paisa: number): string {
  const abs = Math.abs(paisa);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const rest = abs % 100;
  return `${paisa < 0 ? "-" : ""}${whole}${rest ? "." + String(rest).padStart(2, "0") : ""}`;
}
export const formatMoney = (paisa: number) => (paisa < 0 ? "-" : "") + "Rs " + formatAmount(Math.abs(paisa));
export const toRupeesInput = (paisa: number) => {
  const r = paisa % 100;
  return `${Math.floor(paisa / 100)}${r ? "." + String(r).padStart(2, "0") : ""}`;
};
/** bps = hundredths of a percent. Rounds half up to a whole paisa using integers only. */
export const percentOf = (paisa: number, bps: number) => Math.floor((paisa * bps + 5000) / 10000);

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const below1000 = (n: number): string => {
  const h = Math.floor(n / 100), r = n % 100;
  const tail = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? "-" + ONES[r % 10] : "");
  return [h ? ONES[h] + " hundred" : "", tail].filter(Boolean).join(" ");
};
/** Pakistani grouping: crore, lakh, thousand. */
export function rupeesInWords(paisa: number): string {
  let n = Math.floor(Math.abs(paisa) / 100);
  if (n === 0) return "Zero rupees only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000); n %= 10_000_000;
  const lakh = Math.floor(n / 100_000); n %= 100_000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(below1000(crore) + " crore");
  if (lakh) parts.push(below1000(lakh) + " lakh");
  if (thousand) parts.push(below1000(thousand) + " thousand");
  if (n) parts.push(below1000(n));
  const w = parts.join(" ");
  const p = Math.abs(paisa) % 100;
  return w[0].toUpperCase() + w.slice(1) + " rupees" + (p ? ` and ${below1000(p)} paisa` : "") + " only";
}
