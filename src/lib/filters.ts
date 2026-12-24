import type { RecoveryFilter } from "@/server/services/reports";
import { isDate, isMonth, monthEnd, monthOf, monthStart } from "./dates";
import { parseRupees } from "./money";
export type Params = Record<string, string | undefined>;
export const recoveryFilter = (q: Params): RecoveryFilter => ({
  q: q.q, classId: q.class || undefined, sectionId: q.section || undefined, month: q.month && isMonth(q.month) ? q.month : undefined, dueBefore: q.due && isDate(q.due) ? q.due : undefined, min: (q.min && parseRupees(q.min)) || undefined, status: q.status || undefined,
  custom: Object.fromEntries(Object.entries(q).flatMap(([k, v]) => (k.startsWith("cf_") && v ? [[k.slice(3), v]] : []))),
});
export function range(q: Params, today: string) {
  const m = q.month && isMonth(q.month) ? q.month : monthOf(today);
  return q.from && q.to && isDate(q.from) && isDate(q.to) && q.from <= q.to ? { from: q.from, to: q.to, month: "" } : { from: monthStart(m), to: monthEnd(m), month: m };
}
/** True when any of the values contains what was typed. */
export const matches = (q: string, ...v: (string | null | undefined)[]) => v.some((x) => x?.toLowerCase().includes(q.trim().toLowerCase()));
