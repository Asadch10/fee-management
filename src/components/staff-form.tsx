"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type FieldValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Banner } from "@astryxdesign/core/Banner";
import { saveSalaryRecord, saveStaff } from "@/app/actions";
import { OTHER, staffSchema } from "@/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney, parseRupees } from "@/lib/money";
import { customDefs } from "./forms";
import { Block, Fields, Label, type FieldDef, type Option } from "./form";

/** An allowance or a deduction as it is typed. The amount stays text until it is saved. */
export type PayRow = { label: string; kind: "add" | "less"; amountPaisa: string };
const rupees = (t: unknown) => parseRupees(String(t || "0")) ?? 0;
const totals = (rows: PayRow[]) => rows.reduce((a, r) => a + (r.kind === "add" ? 1 : -1) * rupees(r.amountPaisa), 0);
const KINDS = [["add", "Allowances", "Add allowance", "House rent"], ["less", "Deductions", "Add deduction", "Income tax"]] as const;
/** Allowances and deductions, each with its own name, so the slip says what every amount is for. */
function PayItems({ rows, set }: { rows: PayRow[]; set: (r: PayRow[]) => void }) {
  return <div className="space-y-5">{KINDS.map(([kind, title, add, eg]) => <fieldset key={kind}><legend className="mb-1.5 text-sm text-ink-2">{title}<span className="text-ink-3"> (optional)</span></legend><div className="space-y-2">{rows.map((r, i) => r.kind === kind && <div key={i} className="flex gap-2"><Input aria-label={`${title.slice(0, -1)} name`} required maxLength={40} placeholder={eg} value={r.label} onChange={(e) => set(rows.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} /><Input aria-label={`${title.slice(0, -1)} amount in rupees`} required inputMode="decimal" className="tabular w-36 shrink-0 text-right" placeholder="2000" value={r.amountPaisa} onChange={(e) => set(rows.map((x, k) => (k === i ? { ...x, amountPaisa: e.target.value } : x)))} /><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${r.label || title.slice(0, -1).toLowerCase()}`} onClick={() => set(rows.filter((_, k) => k !== i))}><X strokeWidth={1.5} /></Button></div>)}
    <Button type="button" variant="outline" size="sm" onClick={() => set([...rows, { label: "", kind, amountPaisa: "" }])}><Plus strokeWidth={1.5} />{add}</Button></div></fieldset>)}</div>;
}
const Net = ({ label, paisa }: { label: string; paisa: number }) => <p className="tabular flex justify-between border-y py-3"><span>{label}</span><span className={paisa < 0 ? "text-red" : "font-medium"}>{paisa < 0 ? "Deductions are more than the salary" : formatMoney(paisa)}</span></p>;

export function StaffForm({ id, defaults, designations, methods, custom }: { id?: string; defaults: FieldValues; designations: Option[]; methods: Option[]; custom: Option[] }) {
  const form = useForm<FieldValues>({ resolver: zodResolver(staffSchema as never) as never, defaultValues: defaults }), idp = useId(), router = useRouter(), [busy, start] = useTransition(), [error, setError] = useState("");
  const rows = form.watch("payItems") as PayRow[], salary = form.watch("salaryPaisa"), F = (f: FieldDef[]) => <Fields form={form} fields={f} idp={idp} />, half = true;
  const send = form.handleSubmit((v) => start(async () => {
    setError(""); const r = await saveStaff({ id: id ?? null, data: v });
    if (!r.ok) { setError(r.error); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    toast(id ? "Staff member saved" : "Staff member added"); router.push(`/staff/${id ?? r.data}`);
  }), (e) => { setError(e.payItems ? "Give every allowance and deduction a name and an amount." : "Some details need attention. They are marked below."); window.scrollTo({ top: 0, behavior: "smooth" }); });
  return <form onSubmit={send} noValidate>
    {error && <div className="mb-6" role="alert"><Banner status="error" title={error} /></div>}
    <Block title="Person" hint="The CNIC is stored encrypted.">{F([{ name: "photoKey", label: "Photo", type: "file", upload: "photo", optional: true }, { name: "name", label: "Full name" }, { name: "phone", label: "Contact", type: "tel", half, optional: true }, { name: "cnic", label: "CNIC", half, optional: true, hint: id ? "Leave blank to keep the current one" : undefined }])}</Block>
    <Block title="Work">{F([{ name: "designationId", label: "Designation", type: "select", half, empty: "Not set", options: [...designations, { value: OTHER, label: "Other, type it" }] }, { name: "newDesignation", label: "New designation", half, hint: "It is added to the list for next time", show: (x) => x.designationId === OTHER }, { name: "joiningDate", label: "Joining date", type: "date", half }, { name: "status", label: "Status", type: "select", half, options: [{ value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }, { value: "left", label: "Left" }] }])}</Block>
    <Block title="Salary" hint="Every monthly salary slip starts from these figures. You can still adjust one month on its slip."><div className="space-y-5">{F([...(id ? [] : [{ name: "salaryPaisa", label: "Basic monthly salary", type: "money", half } as FieldDef]), { name: "methodId", label: "Paid by", type: "select", half, empty: "Not set", options: methods }])}
      <PayItems rows={rows} set={(r) => form.setValue("payItems", r, { shouldDirty: true })} /><Net label="Salary every month" paisa={rupees(salary) + totals(rows)} /></div></Block>
    {custom.length > 0 && <Block title="More details">{F(customDefs({ custom }))}</Block>}
    <div className="border-t pt-6 lg:pl-[260px]"><Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Add staff member"}</Button></div>
  </form>;
}
/** Changes one month's slip before any of it is paid. The person's usual salary is not touched. */
export function SlipEditor({ r }: { r: { staffId: string; month: string; basic: string; bonus: string; advances: string; note: string; items: PayRow[] } }) {
  const [v, setV] = useState(r), [error, setError] = useState(""), [busy, start] = useTransition(), id = useId(), router = useRouter();
  const money = (k: "basic" | "bonus" | "advances", label: string, optional = true) => <div><Label htmlFor={id + k} optional={optional}>{label}</Label><div className="relative"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-3">Rs</span><Input id={id + k} inputMode="decimal" className="tabular pl-9" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div></div>;
  return <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const x = await saveSalaryRecord({ staffId: v.staffId, month: v.month, basicPaisa: v.basic || "0", bonusPaisa: v.bonus || "0", advancesPaisa: v.advances || "0", payItems: v.items, note: v.note }); if (!x.ok) return setError(x.error); toast("Salary slip saved"); router.refresh(); }); }}>
    {error && <div role="alert"><Banner status="error" title={error} /></div>}
    {money("basic", "Basic salary", false)}<PayItems rows={v.items} set={(items) => setV({ ...v, items })} />
    <div className="grid gap-4 sm:grid-cols-2">{money("bonus", "Bonus")}{money("advances", "Advance taken back")}</div>
    <div><Label htmlFor={id + "n"} optional>Note on the slip</Label><Textarea id={id + "n"} rows={2} maxLength={300} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></div>
    <Net label="Net salary" paisa={rupees(v.basic) + totals(v.items) + rupees(v.bonus) - rupees(v.advances)} /><Button variant="outline" disabled={busy}>{busy ? "Saving…" : "Save slip"}</Button></form>;
}
