"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { Banner } from "@astryxdesign/core/Banner";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { createJob, findStudents, issueChallans, stepJob, updateDraft, voidChallan } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { dueDateFor } from "@/lib/dates";
import { formatMoney, parseRupees, toRupeesInput } from "@/lib/money";
import type { ChallanDiscount, ChallanLine } from "@/server/db/schema";
import type { ClassOption } from "@/server/options";
import { DataTable, type Col, type RowData } from "./data-table";
import { Label, Modal, Select, type Option } from "./form";

export const printUrl = (ids: string[]) => `/print/challans?ids=${ids.join(",")}`;
/** Issues in slices of ten so a whole school never depends on one long request. Safe to repeat: issued ones are skipped. */
export function useIssue() {
  const [p, setP] = useState<{ done: number; total: number } | null>(null), router = useRouter();
  async function issue(ids: string[]) {
    setP({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += 10) { const r = await issueChallans({ ids: ids.slice(i, i + 10) }); if (!r.ok) { toast.error(`${r.error} ${i} of ${ids.length} were issued.`); setP(null); router.refresh(); return false; } setP({ done: Math.min(i + 10, ids.length), total: ids.length }); }
    setP(null); toast(ids.length === 1 ? "Challan issued" : `${ids.length} challans issued`); router.refresh(); return true;
  }
  return { issue, progress: p };
}
export function ChallanTable({ cols, rows, manage }: { cols: Col[]; rows: RowData[]; manage: boolean }) {
  const { issue, progress } = useIssue();
  return <>{progress && <div className="mb-3 rounded-lg border bg-sheet p-4"><ProgressBar label="Issuing challans" value={progress.done} max={progress.total} hasValueLabel formatValueLabel={(v, m) => `${v} of ${m}`} /></div>}
    <DataTable cols={cols} rows={rows} pageSize={100} bulk={(ids, clear) => { const draft = ids.filter((i) => rows.find((r) => r.id === i)?.status === "DRAFT"), printable = ids.filter((i) => !["DRAFT", "VOID"].includes(rows.find((r) => r.id === i)?.status as string)); return <>{manage && draft.length > 0 && <Button size="sm" variant="secondary" disabled={!!progress} onClick={async () => { if (await issue(draft)) clear(); }}>Issue {draft.length}</Button>}{printable.length > 0 && printable.length <= 60 && <Button asChild size="sm" variant="secondary"><a href={printUrl(printable)} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Print {printable.length}</a></Button>}{printable.length > 60 && <span>Print up to 60 at a time</span>}</>; }} /></>;
}
export function IssueButton({ id }: { id: string }) { const { issue, progress } = useIssue(); return <Button disabled={!!progress} onClick={() => issue([id])}>{progress ? "Issuing…" : "Issue challan"}</Button>; }
type Extra = { label: string; text: string };
export function Generate({ classes, month, dueDay, preset }: { classes: ClassOption[]; month: string; dueDay: number; preset: { id: string; name: string }[] }) {
  const [scope, setScope] = useState(preset.length ? "students" : "all"), [cid, setCid] = useState(""), [sid, setSid] = useState(""), [m, setM] = useState(month), [due, setDue] = useState(dueDateFor(month, dueDay)), [prev, setPrev] = useState(true), [extras, setExtras] = useState<Extra[]>([]), [off, setOff] = useState(""), [offLabel, setOffLabel] = useState(""), [notes, setNotes] = useState(""), [picked, setPicked] = useState(preset), [q, setQ] = useState(""), [found, setFound] = useState<{ id: string; name: string; code: string; className: string | null }[]>([]), [error, setError] = useState(""), [job, setJob] = useState<{ done: number; total: number; created: number; skipped: { studentId: string; reason: string }[]; finished: boolean } | null>(null), [running, setRunning] = useState(false);
  useEffect(() => { if (scope !== "students" || q.trim().length < 2) return; const t = setTimeout(async () => { const r = await findStudents({ q }); if (r.ok) setFound(r.data as typeof found); }, 300); return () => clearTimeout(t); }, [q, scope]);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setError(""); setRunning(true);
    const r = await createJob({ scope, classId: cid || null, sectionId: scope === "section" ? sid : null, studentIds: scope === "students" ? picked.map((p) => p.id) : [], month: m, dueDate: due, includePrevious: prev, extras: extras.map((x) => ({ label: x.label, amountPaisa: x.text })), extraDiscountPaisa: off || "0", extraDiscountLabel: offLabel || null, notes: notes || null });
    if (!r.ok) { setError(r.error); setRunning(false); return; }
    for (let tries = 0; ;) { const s = await stepJob({ id: (r.data as { id: string }).id }); if (!s.ok) { if (++tries < 3) continue; setError(s.error); break; } setJob(s.data as NonNullable<typeof job>); if ((s.data as { finished: boolean }).finished) break; }
    setRunning(false);
  }
  if (job) { const why = Object.entries(job.skipped.reduce<Record<string, number>>((a, s) => ({ ...a, [s.reason]: (a[s.reason] ?? 0) + 1 }), {})); return <div className="max-w-xl rounded-lg border bg-sheet p-6"><ProgressBar label={job.finished ? "Finished" : "Creating drafts"} value={job.done} max={job.total} hasValueLabel formatValueLabel={(v, t) => `${v} of ${t} students`} /><p className="mt-5 text-[17px]">{job.created} {job.created === 1 ? "draft" : "drafts"} created</p>{why.map(([k, n]) => <p key={k} className="mt-1 text-sm text-ink-2">{n} skipped: {k.toLowerCase()}</p>)}{error && <p role="alert" className="mt-3 text-sm text-red">{error}</p>}{job.finished && <div className="mt-6 flex gap-2"><Button asChild><Link href={`/challans?month=${m}&status=DRAFT`}>Review drafts</Link></Button><Button variant="outline" onClick={() => setJob(null)}>Generate more</Button></div>}</div>; }
  const sections = classes.find((c) => c.id === cid)?.sections ?? [];
  return <form onSubmit={go} className="max-w-2xl space-y-6">{error && <div role="alert"><Banner status="error" title={error} /></div>}
    <div className="overflow-x-auto"><SegmentedControl label="Who to bill" value={scope} onChange={setScope}><SegmentedControlItem value="all" label="All students" /><SegmentedControlItem value="class" label="A class" /><SegmentedControlItem value="section" label="A section" /><SegmentedControlItem value="students" label="Chosen students" /></SegmentedControl></div>
    {(scope === "class" || scope === "section") && <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="gc">Class</Label><Select id="gc" required value={cid} onChange={(e) => { setCid(e.target.value); setSid(""); }} empty="Choose a class" options={classes.map((c) => ({ value: c.id, label: c.name }))} /></div>{scope === "section" && <div><Label htmlFor="gs">Section</Label><Select id="gs" required value={sid} onChange={(e) => setSid(e.target.value)} empty="Choose a section" options={sections.map((s) => ({ value: s.id, label: s.name }))} /></div>}</div>}
    {scope === "students" && <div><Label htmlFor="gq">Find students</Label><Input id="gq" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setFound([]); }} placeholder="Name or admission number" />{found.length > 0 && <ul className="mt-1 rounded-md border bg-sheet py-1">{found.filter((f) => !picked.some((p) => p.id === f.id)).map((f) => <li key={f.id}><button type="button" className="flex h-9 w-full items-center gap-2 px-3 text-left text-sm hover:bg-well" onClick={() => { setPicked([...picked, f]); setQ(""); setFound([]); }}>{f.name}<span className="text-ink-3">{f.code}, {f.className}</span></button></li>)}</ul>}<ul className="mt-2 flex flex-wrap gap-2">{picked.map((p) => <li key={p.id} className="flex h-8 items-center gap-1 rounded-md bg-green-wash pl-3 pr-1 text-sm">{p.name}<button type="button" aria-label={`Remove ${p.name}`} className="rounded-sm p-1 hover:bg-sheet" onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}><X className="size-3.5" strokeWidth={1.5} /></button></li>)}</ul></div>}
    <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="gm">Billing month</Label><Input id="gm" type="month" required value={m} onChange={(e) => { setM(e.target.value); if (e.target.value) setDue(dueDateFor(e.target.value, dueDay)); }} /></div><div><Label htmlFor="gd">Due date</Label><Input id="gd" type="date" required value={due} onChange={(e) => setDue(e.target.value)} /></div></div>
    <div className="flex items-start gap-3"><Switch id="gp" checked={prev} onCheckedChange={setPrev} /><label htmlFor="gp" className="text-sm">Show the previous balance<span className="block text-[13px] text-ink-3">It is added to the total payable. It is not billed a second time.</span></label></div>
    <fieldset><legend className="mb-1.5 text-sm text-ink-2">Extra charges on every challan</legend><div className="space-y-2">{extras.map((x, i) => <div key={i} className="flex gap-2"><Input aria-label="Charge name" required value={x.label} placeholder="Annual day" onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)))} /><Input aria-label="Charge amount in rupees" required inputMode="decimal" className="tabular w-36 text-right" value={x.text} placeholder="500" onChange={(e) => setExtras(extras.map((y, k) => (k === i ? { ...y, text: e.target.value } : y)))} /><Button type="button" variant="ghost" size="icon" aria-label="Remove charge" onClick={() => setExtras(extras.filter((_, k) => k !== i))}><X strokeWidth={1.5} /></Button></div>)}<Button type="button" variant="outline" size="sm" onClick={() => setExtras([...extras, { label: "", text: "" }])}><Plus strokeWidth={1.5} />Add charge</Button></div></fieldset>
    <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="go" optional>Extra discount in rupees</Label><Input id="go" inputMode="decimal" value={off} onChange={(e) => setOff(e.target.value)} /></div><div><Label htmlFor="gl" optional>Discount name</Label><Input id="gl" value={offLabel} onChange={(e) => setOffLabel(e.target.value)} /></div></div>
    <div><Label htmlFor="gn" optional>Note printed on each challan</Label><Textarea id="gn" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
    <Button size="lg" disabled={running}>{running ? "Working…" : "Create drafts"}</Button></form>;
}
export function DraftEditor({ c, templates }: { c: { id: string; dueDate: string; templateId: string; includePrevious: boolean; notes: string | null; lines: ChallanLine[]; discounts: ChallanDiscount[] }; templates: Option[] }) {
  const [lines, setLines] = useState(c.lines.map((l) => ({ ...l, text: toRupeesInput(l.amountPaisa) }))), [disc, setDisc] = useState(c.discounts.map((l) => ({ ...l, text: toRupeesInput(l.amountPaisa) }))), [due, setDue] = useState(c.dueDate), [tpl, setTpl] = useState(c.templateId), [prev, setPrev] = useState(c.includePrevious), [notes, setNotes] = useState(c.notes ?? ""), [error, setError] = useState(""), [busy, start] = useTransition();
  const sum = (x: { text: string }[]) => x.reduce((a, b) => a + (parseRupees(b.text || "0") ?? 0), 0);
  const rows = <T extends { label: string; text: string }>(list: T[], set: (v: T[]) => void, what: string) => list.map((l, i) => <div key={i} className="flex gap-2"><Input aria-label={`${what} name`} value={l.label} onChange={(e) => set(list.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} /><Input aria-label={`${what} amount in rupees`} inputMode="decimal" className="tabular w-32 shrink-0 text-right" value={l.text} onChange={(e) => set(list.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} /><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${l.label}`} onClick={() => set(list.filter((_, k) => k !== i))}><X strokeWidth={1.5} /></Button></div>);
  return <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const r = await updateDraft({ challanId: c.id, dueDate: due, templateId: tpl, includePrevious: prev, notes, lines: lines.map((l) => ({ componentId: l.componentId, label: l.label, glLabel: l.glLabel || l.label, amountPaisa: l.text })), discounts: disc.map((d) => ({ discountTypeId: d.discountTypeId, label: d.label, amountPaisa: d.text })) }); if (r.ok) toast("Draft saved"); else setError(r.error); }); }}>
    {error && <div role="alert"><Banner status="error" title={error} /></div>}
    <fieldset className="space-y-2"><legend className="mb-1.5 text-sm text-ink-2">Charges</legend>{rows(lines, setLines, "Charge")}<Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { componentId: null, label: "", glLabel: "", amountPaisa: 0, text: "" }])}><Plus strokeWidth={1.5} />Add charge</Button></fieldset>
    <fieldset className="space-y-2"><legend className="mb-1.5 text-sm text-ink-2">Discounts</legend>{rows(disc, setDisc, "Discount")}<Button type="button" size="sm" variant="outline" onClick={() => setDisc([...disc, { discountTypeId: null, label: "", amountPaisa: 0, text: "" }])}><Plus strokeWidth={1.5} />Add discount</Button></fieldset>
    <p className="tabular flex justify-between border-y py-3"><span>This challan</span>{formatMoney(sum(lines) - sum(disc))}</p>
    <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="dd">Due date</Label><Input id="dd" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div><div><Label htmlFor="dt">Template</Label><Select id="dt" value={tpl} onChange={(e) => setTpl(e.target.value)} options={templates} /></div></div>
    <label className="flex items-center gap-3 text-sm"><Checkbox checked={prev} onCheckedChange={(v) => setPrev(!!v)} />Show the previous balance</label>
    <div><Label htmlFor="dn" optional>Note</Label><Textarea id="dn" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div><Button variant="outline" disabled={busy}>{busy ? "Saving…" : "Save draft"}</Button></form>;
}
export function VoidButton({ id, draft }: { id: string; draft: boolean }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(""), [again, setAgain] = useState(!draft), [error, setError] = useState(""), [busy, start] = useTransition(), router = useRouter();
  return <Modal open={open} onOpenChange={setOpen} title={draft ? "Discard this draft" : "Void this challan"} text={draft ? "The draft is kept as void, so the month can be generated again." : "The original stays on record marked void, and its charge is reversed in the ledger."} trigger={<Button variant="outline">{draft ? "Discard" : "Void"}</Button>}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const r = await voidChallan({ challanId: id, reason, reissue: again }); if (!r.ok) return setError(r.error); setOpen(false); toast("Challan voided"); if (r.data) router.push(`/challans/${r.data}`); }); }}>{error && <div role="alert"><Banner status="error" title={error} /></div>}<div><Label htmlFor="vr">Reason</Label><Textarea id="vr" required minLength={3} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div><label className="flex items-center gap-3 text-sm"><Checkbox checked={again} onCheckedChange={(v) => setAgain(!!v)} />Create a replacement draft</label><Button variant="destructive" disabled={busy}>{busy ? "Working…" : draft ? "Discard draft" : "Void challan"}</Button></form></Modal>;
}
