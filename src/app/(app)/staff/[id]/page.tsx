import type { Metadata } from "next";
import { reverseSalary } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Avatar, Details, Money, Page, Section, Sheet, Status } from "@/components/page";
import { formatDate, formatInstant, formatMonth, monthOf } from "@/lib/dates";
import { toRupeesInput } from "@/lib/money";
import { can } from "@/server/context";
import { customOption } from "@/server/options";
import { staffDetail, staffOptions } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Staff member" };
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("staff.view"), { id } = await params, [d, o] = await found(Promise.all([staffDetail(c, id), staffOptions(c)])), { m } = d, manage = can(c, "staff.manage");
  return <Page back={{ href: "/staff", label: "Staff and salaries" }} title={<span className="flex items-center gap-4"><Avatar name={m.name} photoKey={m.photoKey} size={52} /><span>{m.name}<span className="mt-0.5 block text-sm font-normal text-ink-3">{m.code}{d.designation && `, ${d.designation}`}</span></span>{m.status !== "active" && <Status value={m.status} />}</span>}
    actions={manage && <><FormDialog form="salaryChange" label="Change salary" text="Salaries already prepared for a month keep their figures." defaults={{ staffId: id, salaryPaisa: toRupeesInput(m.salaryPaisa), effectiveMonth: monthOf(c.today), reason: "" }} /><FormDialog form="staff" label="Edit" title={`Edit ${m.name}`} id={id} options={{ designations: o.designations, methods: o.methods, custom: o.fields.map(customOption) }} defaults={{ editing: true, name: m.name, phone: m.phone ?? "", cnic: "", designationId: m.designationId ?? "", joiningDate: m.joiningDate, salaryPaisa: toRupeesInput(m.salaryPaisa), methodId: m.methodId ?? "", status: m.status, photoKey: m.photoKey, custom: { ...Object.fromEntries(o.fields.map((f) => [f.id, ""])), ...m.custom } }} /></>}>
    <Section><Sheet className="p-5"><Details items={[["Monthly salary", <Money key="m" paisa={m.salaryPaisa} />], ["Contact", m.phone], ["CNIC", d.cnic], ["Joined", formatDate(m.joiningDate)], ["Paid by", d.method], ["Class teacher of", d.classes.join(", ")], ...o.fields.map((f) => [f.label, m.custom[f.id]] as [string, React.ReactNode])]} /></Sheet></Section>
    <Section title="Salaries">{d.records.length ? <DataTable cols={[{ key: "month", label: "Month", type: "month" }, { key: "basicPaisa", label: "Basic", type: "money", hideOnPhone: true }, { key: "netPaisa", label: "Net", type: "money" }, { key: "paid", label: "Paid", type: "money" }, { key: "pending", label: "Pending", type: "money" }]} rows={d.records} /> : <Empty title="No salaries yet" text="Prepare a month from the Salaries tab." />}</Section>
    {d.payments.length > 0 && <Section title="Payments and vouchers"><DataTable cols={[{ key: "voucherNo", label: "Voucher" }, { key: "date", label: "Date", type: "date" }, { key: "for", label: "For", type: "month", hideOnPhone: true }, { key: "amountPaisa", label: "Amount", type: "money" }, { key: "status", label: "Status", type: "status" }, { key: "act", label: "", type: "node" }]} rows={d.payments.map((p) => ({ id: p.id, voucherNo: p.voucherNo, date: p.date, for: p.snapshot.month, amountPaisa: p.amountPaisa, status: p.reversedAt ? "REVERSED" : "PAID", act: <span className="flex justify-end gap-3"><a className="link self-center text-sm" href={`/api/pdf/voucher/${p.id}`} target="_blank" rel="noreferrer">Voucher PDF</a>{manage && !p.reversedAt && <ActionButton action={reverseSalary} input={{ id: p.id }} size="sm" variant="ghost" label="Reverse" text="The money goes back into the account it came from. The voucher stays on record." reason done="Salary payment reversed" />}</span> }))} /></Section>}
    <Section title="Salary history"><Sheet className="divide-y">{d.history.map((h) => <div key={h.id} className="flex items-baseline justify-between gap-4 px-5 py-3 text-sm"><span>From {formatMonth(h.effectiveMonth)}<span className="block text-[13px] text-ink-3">{h.reason}, {formatInstant(h.createdAt, c.school.timezone)}</span></span><Money paisa={h.salaryPaisa} /></div>)}</Sheet></Section></Page>;
}
