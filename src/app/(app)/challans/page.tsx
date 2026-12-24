import type { Metadata } from "next";
import Link from "next/link";
import { runLateFees } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ChallanTable, DueDates } from "@/components/challan-tools";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { Figures, Money, Page } from "@/components/page";
import { formatMonth, isMonth, monthOf } from "@/lib/dates";
import type { Params } from "@/lib/filters";
import { formatMoney } from "@/lib/money";
import { can } from "@/server/context";
import { classOptions } from "@/server/options";
import { pageCtx } from "@/server/request";
import { challanList } from "@/server/queries";
export const metadata: Metadata = { title: "Challans" };
export default async function Challans({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("fees.view"), q = await searchParams, month = q.month && isMonth(q.month) ? q.month : monthOf(c.today), manage = can(c, "challans.manage");
  const [{ rows: all, late }, classes] = await Promise.all([challanList(c, month, q), classOptions(c)]), shown = q.status ? all.filter((r) => r.status === q.status) : all.filter((r) => r.status !== "VOID"), issued = all.filter((r) => r.lifecycle === "ISSUED"), drafts = all.filter((r) => r.lifecycle === "DRAFT").length;
  return <Page title={`Challans for ${formatMonth(month)}`} actions={<>{late.count > 0 && <ActionButton action={runLateFees} input={{}} confirm label={`Charge ${late.count} late ${late.count === 1 ? "fee" : "fees"}`} text={`${late.count} overdue challans get a late fee, ${formatMoney(late.paisa)} in total. Each challan is charged once.`} done="Late fees charged" />}{manage && issued.some((r) => r.paid < r.netPaisa) && <DueDates month={month} today={c.today} classes={classes} />}{manage && <Button asChild><Link href={`/challans/generate?month=${month}`}>Generate challans</Link></Button>}</>}>
    {all.length > 0 && <Figures items={[{ label: "Billed", value: <Money paisa={issued.reduce((a, r) => a + r.netPaisa, 0)} />, note: `${issued.length} issued` }, { label: "Paid against these", value: <Money paisa={issued.reduce((a, r) => a + r.paid, 0)} /> }, { label: "Still to collect", value: <Money paisa={issued.reduce((a, r) => a + r.netPaisa - r.paid, 0)} /> }, { label: "Drafts to review", value: drafts }]} />}
    <Filters values={{ ...q, month }} items={[{ name: "q", label: "Search", hint: "Student or challan number", type: "search" }, { name: "month", label: "Month", type: "month", keep: true }, { name: "class", label: "Class", empty: "All classes", type: "select", options: classes.map((x) => ({ value: x.id, label: x.name })) }, { name: "status", label: "Status", type: "select", options: [["DRAFT", "Draft"], ["UNPAID", "Unpaid"], ["PARTIAL", "Partial"], ["PAID", "Paid"], ["OVERDUE", "Overdue"], ["VOID", "Void"]].map(([value, label]) => ({ value, label })) }]} />
    {shown.length ? <ChallanTable manage={manage} month={month} today={c.today} rows={shown} cols={[{ key: "name", label: "Student", sub: "code" }, { key: "place", label: "Class", hideOnPhone: true }, { key: "number", label: "Number" }, { key: "dueDate", label: "Due", type: "date", hideOnPhone: true }, { key: "netPaisa", label: "Billed", type: "money" }, { key: "paid", label: "Paid", type: "money", hideOnPhone: true }, { key: "status", label: "Status", type: "status" }]} /> : <Empty title={all.length ? "No challan matches" : `Nothing billed for ${formatMonth(month)}`} text={all.length ? "Clear a filter to see the rest." : "Generate drafts, check them, then issue them together."} action={manage && !all.length && <Button asChild><Link href={`/challans/generate?month=${month}`}>Generate challans</Link></Button>} />}
  </Page>;
}
