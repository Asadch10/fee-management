"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Banner } from "@astryxdesign/core/Banner";
import { changeFees, promoteStudent } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FeeItem, StudentDiscount } from "@/server/db/schema";
import type { ClassOption, FeeOptions } from "@/server/options";
import { FeeEditor, fromFeeState, toFeeState } from "./fee-editor";
import { Label, Modal, Select } from "./form";
export function ChangeFees({ studentId, items, discounts, options, month }: { studentId: string; items: FeeItem[]; discounts: StudentDiscount[]; options: FeeOptions; month: string }) {
  const [open, setOpen] = useState(false), [fee, setFee] = useState(() => toFeeState(items, discounts, options)), [m, setM] = useState(month), [reason, setReason] = useState(""), [error, setError] = useState(""), [busy, start] = useTransition();
  return <Modal wide open={open} onOpenChange={(o) => { setOpen(o); if (o) setFee(toFeeState(items, discounts, options)); }} title="Change fees" text="The new fee applies from the month you choose. Earlier months and issued challans keep the fee they had." trigger={<Button variant="outline">Change fees</Button>}>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const r = await changeFees({ studentId, effectiveMonth: m, reason, ...fromFeeState(fee) }); if (r.ok) { setOpen(false); setReason(""); toast("Fee changed"); } else setError(r.error); }); }}>
      {error && <div role="alert"><Banner status="error" title={error} /></div>}<FeeEditor value={fee} onChange={setFee} options={options} />
      <div><Label htmlFor="fm">From month</Label><Input id="fm" type="month" min={month} value={m} onChange={(e) => setM(e.target.value)} className="w-48" /></div><div><Label htmlFor="fr">Reason</Label><Textarea id="fr" rows={2} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div><Button disabled={busy}>{busy ? "Saving…" : "Save new fee"}</Button></form></Modal>;
}
export function MoveClass({ id, classes, current }: { id: string; classes: ClassOption[]; current: string }) {
  const [open, setOpen] = useState(false), [place, setPlace] = useState(""), [reason, setReason] = useState(""), [error, setError] = useState(""), [busy, start] = useTransition();
  const places = classes.flatMap((c) => (c.sections.length ? c.sections.map((s) => ({ value: `${c.id}|${s.id}`, label: `${c.name} ${s.name}` })) : [{ value: `${c.id}|`, label: c.name }])).filter((p) => p.value !== current);
  return <Modal open={open} onOpenChange={setOpen} title="Move to another class" text="Moves this student within the current session. To promote a whole class at year end, use Session rollover in Settings." trigger={<Button variant="outline">Promote or move</Button>}>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const [classId, sectionId] = place.split("|"); start(async () => { setError(""); const r = await promoteStudent({ id, classId, sectionId, reason }); if (r.ok) { setOpen(false); toast("Student moved"); } else setError(r.error); }); }}>{error && <div role="alert"><Banner status="error" title={error} /></div>}
      <div><Label htmlFor="pl">New class</Label><Select id="pl" required value={place} onChange={(e) => setPlace(e.target.value)} options={places} empty="Choose a class" /></div><div><Label htmlFor="pr">Reason</Label><Textarea id="pr" rows={2} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div><Button disabled={busy}>{busy ? "Moving…" : "Move student"}</Button></form></Modal>;
}
