import type { Metadata } from "next";
import { prepareSalaries } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Figures, Money, Page, TabLinks } from "@/components/page";
import { formatMonth, isMonth, monthOf } from "@/lib/dates";
import type { Params } from "@/lib/filters";
import { toRupeesInput } from "@/lib/money";
import { can } from "@/server/context";
import { customOption } from "@/server/options";
import { salaryMonth, staffList, staffOptions } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Staff and salaries" };
export default async function Staff({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("staff.view"), q = await searchParams, tab = q.tab === "salaries" ? "salaries" : "people", manage = can(c, "staff.manage"), o = await staffOptions(c);
  const add = manage && <FormDialog form="staff" label="Add staff member" variant={tab === "people" ? "default" : "outline"} href="/staff/:id" options={{ designations: o.designations, methods: o.methods, custom: o.fields.map(customOption) }} defaults={{ name: "", phone: "", cnic: "", designationId: "", joiningDate: c.today, salaryPaisa: "", methodId: "", status: "active", photoKey: null, custom: Object.fromEntries(o.fields.map((f) => [f.id, ""])) }} />;
  return <Page title="Staff and salaries" actions={add}><TabLinks base="/staff" tabs={[["people", "Staff"], ["salaries", "Salaries"]]} current={tab} />{tab === "people" ? <People /> : <Salaries />}</Page>;
  async function People() {
    const rows = await staffList(c);
    return rows.length ? <DataTable cols={[{ key: "name", label: "Name", type: "person", sub: "code", photo: "photoKey" }, { key: "designation", label: "Designation" }, { key: "phone", label: "Contact", hideOnPhone: true }, { key: "joined", label: "Joined", type: "date", hideOnPhone: true }, { key: "salary", label: "Salary", type: "money" }, { key: "status", label: "Status", type: "status" }]} rows={rows} /> : <Empty title="No staff yet" text="Add teachers and other staff to run salaries and assign class teachers." action={add} />;
  }
  async function Salaries() {
    const month = q.month && isMonth(q.month) ? q.month : monthOf(c.today), { rows, missing } = await salaryMonth(c, month), sum = (k: "net" | "paid" | "pending") => rows.reduce((a, r) => a + r[k], 0), prepare = manage && missing > 0 && <ActionButton action={prepareSalaries} input={{ month }} label={`Prepare ${missing} ${missing === 1 ? "salary" : "salaries"}`} variant={rows.length ? "outline" : "default"} done="Salaries prepared" />;
    return <><div className="flex flex-wrap items-end justify-between gap-3"><Filters values={{ month, tab }} items={[{ name: "month", label: "Salary month", type: "month", keep: true }]} /><div className="mb-4">{rows.length > 0 && prepare}</div></div>
      {rows.length ? <><Figures items={[{ label: `Payroll for ${formatMonth(month)}`, value: <Money paisa={sum("net")} /> }, { label: "Paid", value: <Money paisa={sum("paid")} /> }, { label: "Pending", value: <Money paisa={sum("pending")} /> }]} />
        <DataTable cols={[{ key: "name", label: "Name", sub: "code" }, { key: "basicPaisa", label: "Basic", type: "money", hideOnPhone: true }, { key: "plus", label: "Added", type: "money", hideOnPhone: true }, { key: "minus", label: "Taken off", type: "money", hideOnPhone: true }, { key: "net", label: "Net", type: "money" }, { key: "pending", label: "Pending", type: "money" }, { key: "status", label: "Status", type: "status" }, ...(manage ? [{ key: "act", label: "", type: "node" as const }] : [])]} rows={rows.map((r) => ({ id: r.id, href: `/staff/${r.staffId}`, name: r.name, code: r.code, basicPaisa: r.basicPaisa, plus: r.allowancesPaisa + r.bonusPaisa, minus: r.deductionsPaisa + r.advancesPaisa, net: r.net, pending: r.pending, status: r.status, act: <span className="flex justify-end gap-2">{r.paid === 0 && <FormDialog form="salaryRecord" size="sm" variant="ghost" label="Adjust" title={`${r.name}, ${formatMonth(month)}`} defaults={{ staffId: r.staffId, month, basicPaisa: toRupeesInput(r.basicPaisa), allowancesPaisa: toRupeesInput(r.allowancesPaisa), bonusPaisa: toRupeesInput(r.bonusPaisa), deductionsPaisa: toRupeesInput(r.deductionsPaisa), advancesPaisa: toRupeesInput(r.advancesPaisa), note: r.note ?? "" }} />}{r.pending > 0 && <FormDialog form="salaryPayment" size="sm" label="Pay" title={`Pay ${r.name}`} options={{ methods: o.methods }} defaults={{ recordId: r.id, amountPaisa: toRupeesInput(r.pending), date: c.today, methodId: r.methodId ?? o.methods[0]?.value ?? "", reference: "" }} />}</span> }))} /></>
        : <Empty title={`No salaries for ${formatMonth(month)}`} text={missing ? "Prepare them from each person's current salary, then adjust before paying." : "Nobody was employed in this month."} action={prepare} />}</>;
  }
}
