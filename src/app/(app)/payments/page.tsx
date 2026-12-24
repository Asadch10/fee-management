import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { Page, Section } from "@/components/page";
import { formatMonth } from "@/lib/dates";
import { range, type Params } from "@/lib/filters";
import { can } from "@/server/context";
import { paymentList } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Payments" };
export default async function Payments({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("payments.view"), q = await searchParams, { from, to, month } = range(q, c.today);
  const { pending, rows, methods } = await paymentList(c, q, from, to), cols = [{ key: "name", label: "Student" }, { key: "date", label: "Date", type: "date" as const }, { key: "receiptNo", label: "Receipt" }, { key: "method", label: "Method", sub: "reference", hideOnPhone: true }, { key: "by", label: "Recorded by", hideOnPhone: true }, { key: "amount", label: "Amount", type: "money" as const }, { key: "state", label: "Status", type: "status" as const }];
  return <Page title={month ? `Payments for ${formatMonth(month)}` : "Payments"} actions={can(c, "payments.record") && <Button asChild><Link href="/payments/new">Record payment</Link></Button>}>
    {pending.length > 0 && <Section title={`Waiting for approval, ${pending.length}`} hint="Nothing is posted to the ledger or cashbook until a second person approves."><DataTable cols={cols.filter((x) => x.key !== "receiptNo")} rows={pending} /></Section>}
    <Section title={pending.length > 0 && month ? formatMonth(month) : undefined}><Filters values={{ ...q, month: month || undefined }} items={[{ name: "q", label: "Search", hint: "Student, receipt or reference", type: "search" }, { name: "month", label: "Month", type: "month", keep: true }, { name: "method", label: "Method", empty: "All methods", type: "select", options: methods }, { name: "state", label: "Status", type: "select", options: [{ value: "POSTED", label: "Received" }, { value: "REVERSED", label: "Reversed" }, { value: "REJECTED", label: "Rejected" }] }]} />
      {rows.length ? <DataTable cols={cols} rows={rows} /> : <Empty title="No payments here" text="Payments recorded in this month appear as they come in." action={can(c, "payments.record") && <Button asChild variant="outline"><Link href="/payments/new">Record payment</Link></Button>} />}</Section></Page>;
}
