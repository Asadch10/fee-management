"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type FieldValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Banner } from "@astryxdesign/core/Banner";
import { admitStudent, matchGuardians, updateStudent } from "@/app/actions";
import { studentSchema } from "@/schemas";
import { Button } from "@/components/ui/button";
import type { ClassOption, FeeOptions } from "@/server/options";
import { customDefs } from "./forms";
import { FeeEditor, fromFeeState, toFeeState, type FeeState } from "./fee-editor";
import { Fields, type FieldDef, type Option } from "./form";

type Match = { studentId: string; code: string; name: string; className: string; familyId: string | null; guardian: string; signal: "cnic" | "phone" | "name" };
const SIGNAL = { cnic: "Same CNIC", phone: "Same contact number", name: "Same name only, a weak match" };
const Block = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => <section className="grid gap-x-10 gap-y-4 border-t py-8 first:border-t-0 first:pt-0 lg:grid-cols-[220px_minmax(0,1fr)]"><div><h2 className="text-[17px]">{title}</h2>{hint && <p className="mt-1 text-sm text-ink-3">{hint}</p>}</div><div className="min-w-0">{children}</div></section>;
export function StudentForm({ id, defaults, classes, fees, custom, canFamily }: { id?: string; defaults: FieldValues; classes: ClassOption[]; fees?: FeeOptions; custom: Option[]; canFamily: boolean }) {
  const form = useForm<FieldValues>({ resolver: zodResolver(studentSchema as never) as never, defaultValues: defaults }), idp = useId(), router = useRouter(), [busy, start] = useTransition(), [error, setError] = useState("");
  const pkg = (cid: string) => { const p = fees?.packages.find((x) => x.id === classes.find((c) => c.id === cid)?.packageId); return fees ? toFeeState(p?.items ?? [], [], fees) : { items: [], discounts: [] }; };
  const [fee, setFee] = useState<FeeState>(() => pkg(defaults.classId)), [matches, setMatches] = useState<Match[] | null>(null), [link, setLink] = useState<string | null>(null), cid = form.watch("classId") as string;
  const sections = classes.find((c) => c.id === cid)?.sections ?? [];
  async function check() { const f = form.getValues("father"); const r = await matchGuardians({ cnic: f?.cnic, phone: f?.phone, name: f?.name, exclude: id }); if (r.ok) { setMatches(r.data as Match[]); setLink(null); } }
  const send = form.handleSubmit((v) => start(async () => {
    setError(""); const r = id ? await updateStudent({ id, data: v }) : await admitStudent({ ...v, ...fromFeeState(fee), linkToStudentId: link, linkReason: link ? `Confirmed at admission: ${SIGNAL[matches!.find((m) => m.studentId === link)!.signal].toLowerCase()}` : null });
    if (!r.ok) { setError(r.error); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    toast(id ? "Student saved" : "Student admitted"); router.push(`/students/${id ?? r.data}`);
  }), () => setError("Some details need attention. They are marked below."));
  const F = ({ f }: { f: FieldDef[] }) => <>{Fields({ form, fields: f, idp })}</>, half = true;
  return (
    <form onSubmit={send} noValidate>
      {error && <div className="mb-6" role="alert"><Banner status="error" title={error} /></div>}
      <Block title="Student">{F({ f: [{ name: "name", label: "Full name" }, { name: "gender", label: "Gender", type: "select", half, options: [{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }] }, { name: "dob", label: "Date of birth", type: "date", half, optional: true }, { name: "admissionDate", label: "Admission date", type: "date", half }, { name: "admissionNo", label: "Admission number", half, optional: true, hint: id ? undefined : "Leave blank to use the next number" }, { name: "address", label: "Address", type: "textarea", optional: true }, { name: "photoKey", label: "Photo", type: "file", upload: "photo", optional: true }] })}</Block>
      <Block title="Class">{F({ f: [{ name: "classId", label: "Class", type: "select", half, empty: "Choose a class", options: classes.map((c) => ({ value: c.id, label: c.name })) }, { name: "sectionId", label: "Section", type: "select", half, empty: sections.length ? "Choose a section" : "No sections", options: sections.map((x) => ({ value: x.id, label: x.name })) }, { name: "classAdmissionDate", label: "Joined this class on", type: "date", half, optional: true }] })}</Block>
      <Block title="Parents and guardians" hint="CNIC numbers are stored encrypted.">{F({ f: [{ name: "father.name", label: "Father's name", half }, { name: "father.phone", label: "Father's contact", type: "tel", half, optional: true }, { name: "father.cnic", label: "Father's CNIC", half, optional: true, hint: id ? "Leave blank to keep the current one" : undefined }, { name: "mother.name", label: "Mother's name", half, optional: true }, { name: "mother.phone", label: "Mother's contact", type: "tel", half, optional: true }, { name: "emergency.name", label: "Emergency contact name", half, optional: true }, { name: "emergency.phone", label: "Emergency contact number", type: "tel", half, optional: true }, { name: "guardianAddress", label: "Guardian address", type: "textarea", optional: true }] })}
        {!id && canFamily && <div className="mt-5"><Button type="button" variant="outline" onClick={check}>Check for brothers and sisters</Button>
          {matches && (matches.length ? <fieldset className="mt-3 rounded-lg border bg-sheet"><legend className="sr-only">Possible siblings</legend><p className="border-b px-4 py-3 text-sm text-ink-2">Choose a child only if you are sure they share parents. Nothing is linked on its own.</p>{[{ studentId: "", name: "Not related, keep separate", code: "", className: "", signal: null }, ...matches].map((m) => <label key={m.studentId} className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-well"><input type="radio" name="link" className="size-4 accent-[var(--green)]" checked={(link ?? "") === m.studentId} onChange={() => setLink(m.studentId || null)} /><span>{m.name}{m.code && <span className="ml-2 text-ink-3">{m.code}, {m.className}</span>}</span>{m.signal && <span className="ml-auto text-[13px] text-ink-3">{SIGNAL[m.signal]}</span>}</label>)}</fieldset> : <p className="mt-2 text-sm text-ink-3">No other child has these guardian details.</p>)}</div>}</Block>
      {custom.length > 0 && <Block title="More details">{F({ f: customDefs({ custom }) })}</Block>}
      {!id && fees && <Block title="Fees" hint="Starts from the class package. Change anything for this student only."><div className="mb-3"><Button type="button" variant="outline" size="sm" disabled={!cid} onClick={() => setFee(pkg(cid))}>Load the class package</Button></div><FeeEditor value={fee} onChange={setFee} options={fees} /></Block>}
      <div className="border-t pt-6 lg:pl-[260px]"><Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : id ? "Save student" : "Admit student"}</Button></div>
    </form>
  );
}
