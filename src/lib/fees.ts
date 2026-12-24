import { percentOf } from "./money";
import type { ChallanDiscount, ChallanLine, FeeItem, SiblingTier, StudentDiscount } from "@/server/db/schema";

type Component = { id: string; name: string; glLabel: string; recurring: boolean; sortOrder: number };
type Discount = { id: string; name: string; kind: string; unit: "paisa" | "bps"; value: number; tiers: SiblingTier[] | null; componentIds: string[] | null; active: boolean };

/** The version in force for a month is the latest one effective on or before it. */
export function versionFor<T extends { effectiveMonth: string; createdAt: number }>(versions: T[], month: string): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.effectiveMonth > month) continue;
    if (!best || v.effectiveMonth > best.effectiveMonth || (v.effectiveMonth === best.effectiveMonth && v.createdAt > best.createdAt)) best = v;
  }
  return best;
}
/** The highest tier at or below the child's position applies, so "3rd child" also covers the 4th. */
export function siblingValue(tiers: SiblingTier[] | null, childOrder: number): number {
  let best: SiblingTier | null = null;
  for (const t of tiers ?? []) if (t.childOrder <= childOrder && (!best || t.childOrder > best.childOrder)) best = t;
  return best?.value ?? 0;
}
export function computeCharges(input: {
  items: FeeItem[]; discounts: StudentDiscount[]; components: Component[]; discountTypes: Discount[];
  childOrder: number | null; // position among active children, null when not in a family of two or more
  billedOneTime: Set<string>;
  extras?: ChallanLine[];
}): { lines: ChallanLine[]; discounts: ChallanDiscount[]; grossPaisa: number; discountPaisa: number; netPaisa: number } {
  const byId = new Map(input.components.map((c) => [c.id, c]));
  const lines: ChallanLine[] = input.items
    .map((i) => ({ i, c: byId.get(i.componentId) }))
    .filter((x) => x.c && x.i.amountPaisa > 0 && (x.c.recurring || !input.billedOneTime.has(x.c.id)))
    .sort((a, b) => a.c!.sortOrder - b.c!.sortOrder)
    .map(({ i, c }) => ({ componentId: c!.id, label: c!.name, glLabel: c!.glLabel, amountPaisa: i.amountPaisa }));
  lines.push(...(input.extras ?? []));
  const gross = lines.reduce((s, l) => s + l.amountPaisa, 0);
  const discounts: ChallanDiscount[] = [];
  let left = gross;
  const apply = (d: Discount, value: number) => {
    const base = lines
      .filter((l) => l.componentId && (d.componentIds?.length ? d.componentIds.includes(l.componentId) : byId.get(l.componentId)?.recurring))
      .reduce((s, l) => s + l.amountPaisa, 0);
    const amount = Math.min(left, base, d.unit === "bps" ? percentOf(base, value) : value);
    if (amount > 0) { discounts.push({ discountTypeId: d.id, label: d.name, amountPaisa: amount }); left -= amount; }
  };
  for (const sd of input.discounts) {
    const d = input.discountTypes.find((t) => t.id === sd.discountTypeId);
    if (d && d.kind !== "sibling") apply(d, sd.value ?? d.value);
  }
  if (input.childOrder) for (const d of input.discountTypes) if (d.active && d.kind === "sibling") apply(d, siblingValue(d.tiers, input.childOrder));
  const discountPaisa = gross - left;
  return { lines, discounts, grossPaisa: gross, discountPaisa, netPaisa: left };
}

export type ChallanStatus = "DRAFT" | "UNPAID" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID";
export function challanStatus(c: { lifecycle: "DRAFT" | "ISSUED" | "VOID"; netPaisa: number; dueDate: string }, paidPaisa: number, today: string): ChallanStatus {
  if (c.lifecycle !== "ISSUED") return c.lifecycle;
  if (paidPaisa >= c.netPaisa) return "PAID";
  if (today > c.dueDate) return "OVERDUE";
  return paidPaisa > 0 ? "PARTIAL" : "UNPAID";
}
/** EMP-0003 for December 2026 is slip EMP-0003-202612, so one person and one month always give the same number. */
export const slipNumber = (staffCode: string, month: string) => `${staffCode}-${month.replace("-", "")}`;
/** The named lines of a slip. Records made before lines had names show their totals as one line each. */
export const slipItems = (r: { items: { label: string; kind: "add" | "less"; amountPaisa: number }[]; allowancesPaisa: number; deductionsPaisa: number }) => r.items.length ? r.items : [...(r.allowancesPaisa ? [{ label: "Allowances", kind: "add" as const, amountPaisa: r.allowancesPaisa }] : []), ...(r.deductionsPaisa ? [{ label: "Deductions", kind: "less" as const, amountPaisa: r.deductionsPaisa }] : [])];
