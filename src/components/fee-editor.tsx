"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, parseRupees, percentOf, toRupeesInput } from "@/lib/money";
import type { FeeItem, StudentDiscount } from "@/server/db/schema";
import type { FeeOptions } from "@/server/options";
import { Select } from "./form";

export type FeeState = { items: { componentId: string; text: string }[]; discounts: { discountTypeId: string; text: string; reason: string }[] };
export const toFeeState = (items: FeeItem[], discounts: StudentDiscount[], o: FeeOptions): FeeState => ({ items: items.map((i) => ({ componentId: i.componentId, text: toRupeesInput(i.amountPaisa) })), discounts: discounts.map((d) => ({ discountTypeId: d.discountTypeId, text: toRupeesInput(d.value ?? o.discounts.find((x) => x.id === d.discountTypeId)?.value ?? 0), reason: d.reason })) });
export const fromFeeState = (f: FeeState) => ({ items: f.items.map((i) => ({ componentId: i.componentId, amountPaisa: parseRupees(i.text || "0") ?? -1 })), discounts: f.discounts.map((d) => ({ discountTypeId: d.discountTypeId, value: parseRupees(d.text || "0") ?? -1, reason: d.reason })) });
export function FeeEditor({ value, onChange, options }: { value: FeeState; onChange: (v: FeeState) => void; options: FeeOptions }) {
  const [pick, setPick] = useState(""), left = options.components.filter((c) => !value.items.some((i) => i.componentId === c.id)), comp = (id: string) => options.components.find((c) => c.id === id), type = (id: string) => options.discounts.find((d) => d.id === id);
  const monthly = value.items.filter((i) => comp(i.componentId)?.recurring).reduce((s, i) => s + (parseRupees(i.text || "0") ?? 0), 0), once = value.items.filter((i) => comp(i.componentId) && !comp(i.componentId)!.recurring).reduce((s, i) => s + (parseRupees(i.text || "0") ?? 0), 0);
  const off = Math.min(monthly, value.discounts.reduce((s, d) => { const n = parseRupees(d.text || "0") ?? 0; return s + (type(d.discountTypeId)?.unit === "bps" ? percentOf(monthly, Math.min(n, 10000)) : n); }, 0));
  const item = (n: number, text: string) => onChange({ ...value, items: value.items.map((i, k) => (k === n ? { ...i, text } : i)) }), disc = (n: number, p: Partial<FeeState["discounts"][0]>) => onChange({ ...value, discounts: value.discounts.map((d, k) => (k === n ? { ...d, ...p } : d)) });
  return (
    <div className="rounded-lg border bg-sheet">
      <ul className="divide-y">{value.items.map((i, n) => <li key={i.componentId} className="flex items-center gap-3 px-4 py-2"><span className="min-w-0 flex-1 truncate text-sm">{comp(i.componentId)?.name ?? "Archived component"}<span className="ml-2 text-[13px] text-ink-3">{comp(i.componentId)?.recurring ? "monthly" : "one time"}</span></span><span className="text-sm text-ink-3">Rs</span><Input aria-label={`${comp(i.componentId)?.name} amount`} inputMode="decimal" className="tabular w-32 text-right" value={i.text} aria-invalid={parseRupees(i.text || "0") === null} onChange={(e) => item(n, e.target.value)} /><Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${comp(i.componentId)?.name}`} onClick={() => onChange({ ...value, items: value.items.filter((_, k) => k !== n) })}><X strokeWidth={1.5} /></Button></li>)}
        {value.discounts.map((d, n) => <li key={d.discountTypeId} className="flex flex-wrap items-center gap-3 px-4 py-2"><span className="min-w-32 flex-1 text-sm text-green-deep">{type(d.discountTypeId)?.name ?? "Discount"}</span><Input aria-label="Reason for discount" placeholder={type(d.discountTypeId)?.requiresReason ? "Reason, required" : "Reason"} className="w-52" value={d.reason} onChange={(e) => disc(n, { reason: e.target.value })} /><span className="w-5 text-right text-sm text-ink-3">{type(d.discountTypeId)?.unit === "bps" ? "%" : "Rs"}</span><Input aria-label="Discount value" inputMode="decimal" className="tabular w-32 text-right" value={d.text} onChange={(e) => disc(n, { text: e.target.value })} /><Button type="button" variant="ghost" size="icon-sm" aria-label="Remove discount" onClick={() => onChange({ ...value, discounts: value.discounts.filter((_, k) => k !== n) })}><X strokeWidth={1.5} /></Button></li>)}
        {!value.items.length && <li className="px-4 py-5 text-sm text-ink-3">No fee is set. Add a charge below.</li>}</ul>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        <Select aria-label="Add a charge or discount" className="w-60" value={pick} onChange={(e) => setPick(e.target.value)} empty="Add a charge or discount" options={[...left.map((c) => ({ value: `c:${c.id}`, label: c.name, group: "Charges" })), ...options.discounts.filter((d) => !value.discounts.some((x) => x.discountTypeId === d.id)).map((d) => ({ value: `d:${d.id}`, label: d.name, group: "Discounts" }))]} />
        <Button type="button" variant="outline" disabled={!pick} onClick={() => { const id = pick.slice(2); onChange(pick[0] === "c" ? { ...value, items: [...value.items, { componentId: id, text: "" }] } : { ...value, discounts: [...value.discounts, { discountTypeId: id, text: toRupeesInput(type(id)!.value), reason: "" }] }); setPick(""); }}><Plus strokeWidth={1.5} />Add</Button>
        <p className="tabular ml-auto text-sm"><span className="text-ink-3">Monthly </span>{formatMoney(monthly - off)}{once > 0 && <><span className="ml-4 text-ink-3">Once </span>{formatMoney(once)}</>}</p>
      </div>
    </div>
  );
}
