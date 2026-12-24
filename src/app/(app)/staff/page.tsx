import type { Metadata } from "next";
import Link from "next/link";
import { prepareSalaries } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Figures, Money, Page, TabLinks } from "@/components/page";
import { SlipTable } from "@/components/slip-table";
import { Button } from "@/components/ui/button";
import { formatDate, formatMonth, isMonth, monthOf } from "@/lib/dates";
import { matches, type Params } from "@/lib/filters";
import { toRupeesInput } from "@/lib/money";
import { can } from "@/server/context";
import { salaryMonth, staffList, staffOptions } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Staff and salaries" };
export default async function Staff({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("staff.view"), q = await searchParams, slips = q.tab === "salaries", manage = can(c, "staff.manage"), o = await staffOptions(c), month = q.month && isMonth(q.month) ? q.month : monthOf(c.today), pay = slips ? await salaryMonth(c, month) : null;
  const add = manage && <Button asChild><Link href="/staff/new">Add staff member</Link></Button>, make = pay && manage && pay.missing > 0 && <ActionButton action={prepareSalaries} input={{ month }} variant="default" label={`Generate ${pay.missing} salary ${pay.missing === 1 ? "slip" : "slips"}`} done={`Salary slips for ${formatMonth(month)} are ready`} />;
  return <Page title="Staff and salaries" actions={slips ? make : add}><TabLinks base="/staff" tabs={[["people", "Staff"], ["salaries", "Salary slips"]]} current={slips ? "salaries" : "people"} />{pay ? <Slips {...pay} /> : <People />}</Page>;
  async function People() {
    const all = await staffList(c), rows = all.filter((r) => (!q.q || matches(q.q, r.name, r.code, r.phone)) && (!q.role || r.designationId === q.role) && (q.status ? q.status === "all" || r.status === q.status : r.status !== "left"));
    if (!all.length) return <Empty title="No staff yet" text="Add teachers and other staff. Their salary slips are then one click every month." action={add} />;
    return <><Figures items={[{ label: "Working here", value: all.filter((r) => r.status === "active").length }, { label: "On leave", value: all.filter((r) => r.status === "on_leave").length }, { label: "Salaries every month", value: <Money paisa={all.filter((r) => r.status !== "left").reduce((a, r) => a + r.salary, 0)} />, note: "With allowances and deductions" }]} />
      <Filters values={q} items={[{ name: "q", label: "Search", hint: "Name, staff ID or contact", type: "search" }, { name: "role", label: "Designation", empty: "All designations", type: "select", options: o.designations }, { name: "status", label: "Status", empty: "Current staff", type: "select", options: [{ value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }, { value: "left", label: "Left" }, { value: "all", label: "Everyone" }] }]} />
      {rows.length ? <DataTable cols={[{ key: "name", label: "Name", type: "person", sub: "code", photo: "photoKey" }, { key: "designation", label: "Designation" }, { key: "phone", label: "Contact", hideOnPhone: true }, { key: "joined", label: "Joined", type: "date", hideOnPhone: true }, { key: "salary", label: "Salary", type: "money" }, { key: "status", label: "Status", type: "status", hideOnPhone: true }]} rows={rows} /> : <Empty title="Nobody matches" text="Try a shorter name, or clear a filter." />}</>;
  }
  function Slips({ rows: all }: NonNullable<typeof pay>) {
    const rows = all.filter((r) => (!q.q || matches(q.q, r.name, r.code)) && (!q.status || r.status === q.status)), sum = (k: "net" | "paid" | "pending") => all.reduce((a, r) => a + r[k], 0), future = month > monthOf(c.today);
    return <>{all.length > 0 && <Figures items={[{ label: `Salaries for ${formatMonth(month)}`, value: <Money paisa={sum("net")} />, note: `${all.length} ${all.length === 1 ? "slip" : "slips"}` }, { label: "Paid", value: <Money paisa={sum("paid")} /> }, { label: "Still to pay", value: <Money paisa={sum("pending")} /> }]} />}
      <Filters values={{ ...q, month, tab: "salaries" }} items={[{ name: "q", label: "Search", hint: "Name or staff ID", type: "search" }, { name: "month", label: "Month", type: "month", keep: true }, { name: "status", label: "Status", type: "select", options: [{ value: "UNPAID", label: "Unpaid" }, { value: "PARTIAL", label: "Partial" }, { value: "PAID", label: "Paid" }] }]} />
      {rows.length ? <SlipTable cols={[{ key: "name", label: "Name", type: "person", sub: "code", photo: "photoKey" }, { key: "basicPaisa", label: "Basic", type: "money", hideOnPhone: true }, { key: "plus", label: "Added", type: "money", hideOnPhone: true }, { key: "minus", label: "Deducted", type: "money", hideOnPhone: true }, { key: "net", label: "Net salary", type: "money" }, { key: "pending", label: "Still to pay", type: "money", hideOnPhone: true }, { key: "status", label: "Status", type: "status" }, ...(manage ? [{ key: "act", label: "", type: "node" as const }] : [])]} rows={rows.map((r) => ({ id: r.id, href: `/staff/slips/${r.id}`, name: r.name, code: r.code, photoKey: r.photoKey, basicPaisa: r.basicPaisa, plus: r.allowancesPaisa + r.bonusPaisa, minus: r.deductionsPaisa + r.advancesPaisa, net: r.net, pending: r.pending, status: r.status, act: r.pending > 0 && <FormDialog form="salaryPayment" size="sm" label="Pay" title={`Pay ${r.name}`} options={{ methods: o.methods }} defaults={{ recordId: r.id, amountPaisa: toRupeesInput(r.pending), date: c.today, methodId: r.methodId ?? o.methods[0]?.value ?? "", reference: "" }} /> }))} />
        : all.length ? <Empty title="No slip matches" text="Clear a filter to see the rest." /> : <Empty title={`No salary slips for ${formatMonth(month)}`} text={future ? `They can be generated from ${formatDate(`${month}-01`)}.` : pay!.missing ? "One click makes a slip for everyone, from their salary, allowances and deductions. You can adjust any slip before paying it." : "Nobody was employed in this month."} />}</>;
  }
}
