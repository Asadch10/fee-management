import type { Metadata } from "next";
import Link from "next/link";
import { setStudentStatus, unlinkFamily } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Avatar, Details, Figures, Money, Page, Section, Sheet, Status, TabLinks } from "@/components/page";
import { ChangeFees, MoveClass } from "@/components/student-actions";
import { actionLabel } from "@/lib/activity";
import { formatDate, formatInstant, formatMonth, monthOf } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { can } from "@/server/context";
import { classOptions, customFields, feeOptions } from "@/server/options";
import { found, pageCtx } from "@/server/request";
import { studentActivity, studentChallans, studentFamily, studentFees, studentHeader, studentLedger, studentPayments } from "@/server/queries";
import { guardiansOf } from "@/server/services/students";
export const metadata: Metadata = { title: "Student" };
const KIND: Record<string, string> = { CHARGE: "Charge", PAYMENT: "Payment", ADJUSTMENT: "Adjustment", REVERSAL: "Reversal", CARRY_FORWARD: "Carried forward" };
export default async function Student({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const c = await pageCtx("students.view"), { id } = await params, { st, place, session, owed, fee } = await found(studentHeader(c, id)), fin = can(c, "fees.view"), pays = can(c, "payments.view"), manage = can(c, "students.manage");
  const tabs: [string, string][] = [["details", "Details"], ...(fin ? [["fees", "Fees"], ["challans", "Challans"]] as [string, string][] : []), ...(pays ? [["payments", "Payments"], ["ledger", "Ledger"]] as [string, string][] : []), ...(c.role.key !== "teacher" ? [["family", "Family"]] as [string, string][] : []), ...(can(c, "audit.view") ? [["activity", "Activity"]] as [string, string][] : [])];
  const want = (await searchParams).tab, tab = want && tabs.some(([k]) => k === want) ? want : "details";
  const rel: Record<string, string> = { father: "Father", mother: "Mother", emergency: "Emergency contact", guardian: "Guardian" };
  return (
    <Page back={{ href: "/students", label: "Students" }} title={<span className="flex items-center gap-4"><Avatar name={st.name} photoKey={st.photoKey} size={52} /><span>{st.name}<span className="mt-0.5 block text-sm font-normal text-ink-3">{st.code}, {place}</span></span>{st.status !== "active" && <Status value={st.status} />}</span>}
      actions={<>{can(c, "payments.record") && owed > 0 && <Button asChild><Link href={`/payments/new?student=${id}`}>Record payment</Link></Button>}{manage && <Button asChild variant="outline"><Link href={`/students/${id}/edit`}>Edit</Link></Button>}{manage && st.status === "active" && <><MoveClass id={id} classes={await classOptions(c)} current={`${st.classId}|${st.sectionId ?? ""}`} /><ActionButton action={setStudentStatus} input={{ id, status: "inactive" }} label="Withdraw" text="The student becomes inactive. Their ledger, challans and family link stay as they are." reason done="Student withdrawn" /></>}{manage && st.status === "inactive" && <ActionButton action={setStudentStatus} input={{ id, status: "active" }} label="Readmit" reason done="Student readmitted" />}</>}>
      {pays && <Figures items={[{ label: "Owes now", value: <Money paisa={owed} />, note: owed < 0 ? "In credit" : undefined }, ...(fee ? [{ label: "Monthly fee", value: <Money paisa={fee.netPaisa} />, note: fee.discountPaisa ? `After ${formatMoney(fee.discountPaisa)} discount` : "Next challan, before any previous balance" }] : []), { label: "Session", value: session }]} />}
      <TabLinks base={`/students/${id}`} tabs={tabs} current={tab} />
      {tab === "details" && <DetailsTab />}{tab === "fees" && <FeesTab />}{tab === "challans" && <ChallansTab />}{tab === "payments" && <PaymentsTab />}{tab === "ledger" && <LedgerTab />}{tab === "family" && <FamilyTab />}{tab === "activity" && <ActivityTab />}
    </Page>
  );
  async function DetailsTab() {
    const [g, fields] = await Promise.all([c.role.key === "teacher" ? [] : guardiansOf(c, id), customFields(c, "student")]);
    return <><Section title="Student"><Sheet className="p-5"><Details items={[["Admission number", st.admissionNo], ["Admitted on", formatDate(st.admissionDate)], ["In this class since", formatDate(st.classAdmissionDate)], ["Gender", st.gender[0].toUpperCase() + st.gender.slice(1)], ["Date of birth", st.dob && formatDate(st.dob)], ["Address", st.address], ...fields.map((f) => [f.label, f.type === "date" && st.custom[f.id] ? formatDate(st.custom[f.id]) : st.custom[f.id]] as [string, React.ReactNode])]} /></Sheet></Section>
      {g.length > 0 && <Section title="Parents and guardians"><Sheet className="divide-y">{g.map((x) => <Details key={x.relation} className="p-5" items={[[rel[x.relation], x.name], ["Contact", x.phone], ...(x.relation === "emergency" ? [] : [["CNIC", x.cnic] as [string, React.ReactNode]])]} />)}</Sheet></Section>}</>;
  }
  async function FeesTab() {
    const [{ versions, comps, types, now }, options] = await Promise.all([studentFees(c, id), feeOptions(c)]), name = (x: string) => comps.find((k) => k.id === x)?.name ?? "Charge";
    return <Section title="Fee history" hint="Each change starts from a month and leaves earlier months as they were." actions={can(c, "fees.manage") && <ChangeFees studentId={id} items={(versions[0] ?? now)?.items ?? []} discounts={(versions[0] ?? now)?.discounts ?? []} options={options} month={monthOf(c.today)} />}>
      <ol className="space-y-3">{versions.map((v) => { const total = v.items.filter((i) => comps.find((k) => k.id === i.componentId)?.recurring).reduce((a, i) => a + i.amountPaisa, 0); return <li key={v.id}><Sheet className="p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3>From {formatMonth(v.effectiveMonth)}{v.id === now?.id && <span className="ml-3 text-[13px] font-normal text-green">In force now</span>}</h3><span className="text-sm"><Money paisa={total} /> monthly</span></div>
        <ul className="mt-3 grid gap-x-8 text-sm sm:grid-cols-2">{v.items.map((i) => { const was = v.previous?.items.find((x) => x.componentId === i.componentId)?.amountPaisa; return <li key={i.componentId} className="flex justify-between border-b py-2"><span className="text-ink-2">{name(i.componentId)}</span><span>{v.previous && was !== i.amountPaisa && <s className="tabular mr-2 text-ink-3">{was === undefined ? "new" : formatMoney(was)}</s>}<Money paisa={i.amountPaisa} /></span></li>; })}{v.discounts.map((d) => { const t = types.find((x) => x.id === d.discountTypeId), val = d.value ?? t?.value ?? 0; return <li key={d.discountTypeId} className="flex justify-between border-b py-2 text-green-deep"><span>{t?.name}{d.reason && <span className="text-ink-3">, {d.reason}</span>}</span><span className="tabular">{t?.unit === "bps" ? `${val / 100}%` : formatMoney(val)}</span></li>; })}</ul>
        <p className="mt-3 text-[13px] text-ink-3">{v.reason}. {v.userName}, {formatInstant(v.createdAt, c.school.timezone)}</p></Sheet></li>; })}</ol></Section>;
  }
  async function ChallansTab() {
    const list = await studentChallans(c, id);
    return list.length ? <DataTable cols={[{ key: "month", label: "Month", type: "month" }, { key: "number", label: "Number" }, { key: "due", label: "Due", type: "date" }, { key: "net", label: "Billed", type: "money" }, { key: "paid", label: "Paid", type: "money" }, { key: "status", label: "Status", type: "status" }]} rows={list} /> : <Empty title="No challans yet" text="Challans appear here once they are generated for a month." />;
  }
  async function PaymentsTab() {
    const list = await studentPayments(c, id);
    return list.length ? <DataTable cols={[{ key: "date", label: "Date", type: "date" }, { key: "receiptNo", label: "Receipt" }, { key: "method", label: "Method", sub: "reference" }, { key: "amount", label: "Amount", type: "money" }, { key: "state", label: "Status", type: "status" }]} rows={list} /> : <Empty title="No payments yet" text="Payments and their receipts appear here." />;
  }
  async function LedgerTab() {
    const list = await studentLedger(c, id); let run = 0; const rows = list.map((e) => { run += e.amountPaisa; return { id: e.id, date: e.date, type: KIND[e.type], note: e.note, amount: e.amountPaisa, balance: run }; }).reverse();
    return <Section hint="Every entry is permanent. The balance is the sum of these lines and is not stored anywhere." actions={can(c, "ledger.adjust") && <FormDialog form="adjustment" label="Post adjustment" text="For waivers and corrections. It changes what the student owes and leaves issued challans as they are." defaults={{ studentId: id, direction: "reduce", amountPaisa: "", reason: "" }} />}>{rows.length ? <DataTable cols={[{ key: "date", label: "Date", type: "date", sortable: false }, { key: "type", label: "Entry", sortable: false }, { key: "note", label: "Note", sortable: false }, { key: "amount", label: "Amount", type: "money", sortable: false }, { key: "balance", label: "Balance", type: "money", sortable: false }]} rows={rows} /> : <Empty title="The ledger is empty" text="The first issued challan starts it." />}</Section>;
  }
  async function FamilyTab() {
    const { fam, kids, history: hist } = await studentFamily(c, id, st.familyId), ok = can(c, "families.manage"), word = { link: "Linked", move: "Moved to another family", merge: "Family merged", unlink: "Unlinked" };
    return <><Section title={fam ? <Link className="link" href={`/families/${fam.id}`}>{fam.name}, {fam.code}</Link> : "Family"} actions={ok && <><FormDialog form="link" label={fam ? "Move to another family" : "Link a brother or sister"} text="Check the guardians yourself before you confirm. A shared name or number alone is not enough." defaults={{ studentId: id, target: "", reason: "" }} />{fam && <ActionButton action={unlinkFamily} input={{ id }} label="Unlink" reason done="Unlinked" />}</>}>{kids.length ? <DataTable cols={[{ key: "name", label: "Child", sub: "code" }, { key: "className", label: "Class" }, { key: "status", label: "Status", type: "status" }]} rows={kids.map((k) => ({ ...k, href: `/students/${k.id}` }))} /> : <Empty title="Not linked to a family" text="Linking brothers and sisters shows one family balance and applies sibling discounts." />}</Section>
      {hist.length > 0 && <Section title="Link history"><Sheet className="divide-y">{hist.map((h) => <p key={h.id} className="px-5 py-3 text-sm">{word[h.action]}: {h.reason}<span className="block text-[13px] text-ink-3">{formatInstant(h.createdAt, c.school.timezone)}</span></p>)}</Sheet></Section>}</>;
  }
  async function ActivityTab() {
    const list = await studentActivity(c, id);
    return <Sheet className="divide-y">{list.map((a) => <p key={a.id} className="px-5 py-3 text-sm">{actionLabel(a.action)}, {a.label}{a.reason && <span className="text-ink-2">: {a.reason}</span>}<span className="block text-[13px] text-ink-3">{a.userName}, {formatInstant(a.createdAt, c.school.timezone)}</span></p>)}</Sheet>;
  }
}
