import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { reverseSalary } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Avatar, Details, Money, Page, Section, Sheet, Status } from "@/components/page";
import { formatDate, formatInstant, formatMonth, monthOf } from "@/lib/dates";
import { toRupeesInput } from "@/lib/money";
import { can } from "@/server/context";
import { staffDetail, staffOptions } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Staff member" };
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("staff.view"), { id } = await params, [d, o] = await found(Promise.all([staffDetail(c, id), staffOptions(c)])), { m } = d, manage = can(c, "staff.manage"), list = (k: "add" | "less") => { const x = m.payItems.filter((i) => i.kind === k); return x.length ? x.map((i) => <span key={i.label} className="block">{i.label} <Money paisa={i.amountPaisa} /></span>) : "None"; };
  return <Page back={{ href: "/staff", label: "Staff and salaries" }} title={<span className="flex items-center gap-4"><Avatar name={m.name} photoKey={m.photoKey} size={52} /><span>{m.name}<span className="mt-0.5 block text-sm font-normal text-ink-3">{m.code}{d.designation && `, ${d.designation}`}</span></span>{m.status !== "active" && <Status value={m.status} />}</span>}
    actions={manage && <><FormDialog form="salaryChange" label="Change salary" text="Salary slips already generated keep their figures." defaults={{ staffId: id, salaryPaisa: toRupeesInput(m.salaryPaisa), effectiveMonth: monthOf(c.today), reason: "" }} /><Button asChild variant="outline"><Link href={`/staff/${id}/edit`}>Edit</Link></Button></>}>
    <Section><Sheet className="p-5"><Details items={[["Basic salary", <Money key="m" paisa={m.salaryPaisa} />], ["Allowances", list("add")], ["Deductions", list("less")], ["Contact", m.phone], ["CNIC", d.cnic], ["Joined", formatDate(m.joiningDate)], ["Paid by", d.method], ["Class teacher of", d.classes.join(", ")], ...o.fields.map((f) => [f.label, m.custom[f.id]] as [string, React.ReactNode])]} /></Sheet></Section>
    <Section title="Salary slips">{d.records.length ? <DataTable cols={[{ key: "month", label: "Month", type: "month" }, { key: "basicPaisa", label: "Basic", type: "money", hideOnPhone: true }, { key: "netPaisa", label: "Net salary", type: "money" }, { key: "pending", label: "Still to pay", type: "money", hideOnPhone: true }, { key: "status", label: "Status", type: "status" }]} rows={d.records.map((r) => ({ id: r.id, href: `/staff/slips/${r.id}`, month: r.month, basicPaisa: r.basicPaisa, netPaisa: r.netPaisa, pending: r.pending, status: r.pending <= 0 ? "PAID" : r.paid ? "PARTIAL" : "UNPAID" }))} /> : <Empty title="No salary slips yet" text="Generate a month from the Salary slips tab." />}</Section>
    {d.payments.length > 0 && <Section title="Payments and vouchers"><DataTable cols={[{ key: "voucherNo", label: "Voucher" }, { key: "date", label: "Date", type: "date" }, { key: "for", label: "For", type: "month", hideOnPhone: true }, { key: "amountPaisa", label: "Amount", type: "money" }, { key: "status", label: "Status", type: "status" }, { key: "act", label: "", type: "node" }]} rows={d.payments.map((p) => ({ id: p.id, voucherNo: p.voucherNo, date: p.date, for: p.snapshot.month, amountPaisa: p.amountPaisa, status: p.reversedAt ? "REVERSED" : "PAID", act: <span className="flex justify-end gap-3"><a className="link self-center text-sm" href={`/api/pdf/voucher/${p.id}`} target="_blank" rel="noreferrer">Voucher PDF</a>{manage && !p.reversedAt && <ActionButton action={reverseSalary} input={{ id: p.id }} size="sm" variant="ghost" label="Reverse" text="The money goes back into the account it came from. The voucher stays on record." reason done="Salary payment reversed" />}</span> }))} /></Section>}
    <Section title="Basic salary history"><Sheet className="divide-y">{d.history.map((h) => <div key={h.id} className="flex items-baseline justify-between gap-4 px-5 py-3 text-sm"><span>From {formatMonth(h.effectiveMonth)}<span className="block text-[13px] text-ink-3">{h.reason}, {formatInstant(h.createdAt, c.school.timezone)}</span></span><Money paisa={h.salaryPaisa} /></div>)}</Sheet></Section></Page>;
}
