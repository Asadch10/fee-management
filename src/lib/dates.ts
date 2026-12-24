/* Dates are YYYY-MM-DD and months YYYY-MM, both in the school's timezone. Instants are UTC milliseconds. */
export function todayIn(tz: string, at: number = Date.now()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const monthOf = (date: string) => date.slice(0, 7);
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
}
export const monthStart = (month: string) => month + "-01";
export const monthEnd = (month: string) => addDays(monthStart(addMonths(month, 1)), -1);
export function dueDateFor(month: string, day: number): string {
  const last = Number(monthEnd(month).slice(8));
  return `${month}-${String(Math.min(Math.max(1, day), last)).padStart(2, "0")}`;
}
/** The usual due date, or a week from today when that day has already gone. */
export const nextDueDate = (month: string, day: number, today: string) => { const d = dueDateFor(month, day); return d < today ? addDays(today, 7) : d; };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const formatMonth = (m: string) => `${M[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const formatMonthShort = (m: string) => M[Number(m.slice(5, 7)) - 1].slice(0, 3);
export const formatDate = (d: string | null | undefined) => (d ? `${Number(d.slice(8, 10))} ${M[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${d.slice(0, 4)}` : "—");
export const formatInstant = (ms: number, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(ms);
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isDate = (s: string) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
