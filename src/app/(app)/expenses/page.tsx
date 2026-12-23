import type { Metadata } from "next";
import Link from "next/link";
import { reverseExpense } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Money, Page, Section, Sheet, TabLinks } from "@/components/page";
import { formatMonth, formatMonthShort } from "@/lib/dates";
import { range, type Params } from "@/lib/filters";
import { formatAmount } from "@/lib/money";
import { can } from "@/server/context";
import { expenseList, expenseYear, moneyOptions } from "@/server/queries";
import { pageCtx } from "@/server/request";
import { expensesByCategory } from "@/server/services/reports";
export const metadata: Metadata = { title: "Expenses" };
export default async function Expenses({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("expenses.manage", "reports.view"), q = await searchParams, tab = q.tab === "year" ? "year" : "month", manage = can(c, "expenses.manage"), o = await moneyOptions(c);
  const add = manage && <FormDialog form="expense" label="Record expense" variant="default" options={{ categories: o.categories, methods: o.methods }} defaults={{ title: "", categoryId: "", amountPaisa: "", date: c.today, methodId: o.methods[0]?.value ?? "", description: "", receiptFileId: null }} />;
  return <Page wide title="Expenses" actions={add}><TabLinks base="/expenses" tabs={[["month", "By month"], ["year", "Whole year"]]} current={tab} />{tab === "month" ? <Month /> : <Year />}</Page>;
  async function Month() {
    const { from, to, month } = range(q, c.today), [rows, cats] = await Promise.all([expenseList(c, from, to, q.category), expensesByCategory(c, from, to)]), total = cats.reduce((a, x) => a + x.amountPaisa, 0), top = Math.max(1, ...cats.map((x) => x.amountPaisa));
    return <><Filters values={{ ...q, month: month || undefined }} items={[{ name: "month", label: "Month", type: "month", keep: true }, { name: "category", label: "All categories", type: "select", options: o.categories }]} />
      {rows.length ? <div className="grid grid-cols-[minmax(0,1fr)] gap-8 2xl:grid-cols-[minmax(0,1fr)_320px]"><DataTable cols={[{ key: "title", label: "Expense", sub: "category" }, { key: "date", label: "Date", type: "date", hideOnPhone: true }, { key: "method", label: "Paid by", hideOnPhone: true }, { key: "by", label: "Recorded by", hideOnPhone: true }, { key: "amount", label: "Amount", type: "money" }, { key: "act", label: "", type: "node" }]} rows={rows.map((e) => ({ id: e.id, title: e.title, category: e.category, date: e.date, method: e.method, by: e.by, amount: e.amount, act: <span className="flex items-center justify-end gap-3 text-sm">{e.receipt && <a className="link" href={`/api/files/${e.receipt}`} target="_blank" rel="noreferrer">Receipt</a>}{e.reversedAt ? <span className="text-red" title={e.why ?? ""}>Reversed</span> : manage && <ActionButton action={reverseExpense} input={{ id: e.id }} size="sm" variant="ghost" label="Reverse" text="The money goes back into the account today. The expense stays on record." reason done="Expense reversed" />}</span> }))} />
        <Section title={`Spent in ${month ? formatMonth(month) : "this period"}`}><Sheet><p className="border-b px-4 py-4 text-[22px]"><Money paisa={total} /></p><div className="divide-y">{cats.map((x) => <div key={x.name} className="px-4 py-3 text-sm"><div className="flex justify-between"><span>{x.name}</span><Money paisa={x.amountPaisa} /></div><div aria-hidden className="mt-2 h-1.5 rounded-sm bg-well"><div className="h-full rounded-sm bg-green" style={{ width: `${Math.max(0, (x.amountPaisa / top) * 100)}%` }} /></div></div>)}</div></Sheet></Section></div> : <Empty title={`No expenses in ${month ? formatMonth(month) : "this period"}`} text="Bills, repairs and supplies you record appear here by category." />}</>;
  }
  async function Year() {
    const year = /^\d{4}$/.test(q.year ?? "") ? q.year! : c.today.slice(0, 4), r = await expenseYear(c, year), y = Number(year), n = (v: number) => (v ? formatAmount(v) : <span className="text-ink-3">0</span>);
    return <><nav aria-label="Year" className="mb-4 flex items-center gap-4 text-sm"><Link className="link" href={`/expenses?tab=year&year=${y - 1}`}>{y - 1}</Link><span className="text-[17px]">{year}</span>{y < Number(c.today.slice(0, 4)) && <Link className="link" href={`/expenses?tab=year&year=${y + 1}`}>{y + 1}</Link>}</nav>
      {r.list.length ? <Sheet className="overflow-x-auto"><table className="tabular w-full min-w-[1080px] text-sm"><caption className="sr-only">Expenses by category and month, in rupees</caption><thead><tr className="border-b text-ink-3"><th className="sticky left-0 bg-sheet px-4 py-3 text-left font-normal">Category, Rs</th>{r.months.map((_, i) => <th key={i} className="px-2 text-right font-normal">{formatMonthShort(`${year}-${String(i + 1).padStart(2, "0")}`)}</th>)}<th className="px-4 text-right font-normal">Year</th></tr></thead><tbody>{r.list.map((x) => <tr key={x.name} className="border-b"><th className="sticky left-0 bg-sheet px-4 py-2.5 text-left font-normal">{x.name}</th>{x.months.map((v, i) => <td key={i} className="px-2 text-right">{n(v)}</td>)}<td className="px-4 text-right font-medium">{n(x.total)}</td></tr>)}</tbody><tfoot><tr className="font-medium"><th className="sticky left-0 bg-sheet px-4 py-3 text-left font-medium">Total</th>{r.months.map((v, i) => <td key={i} className="px-2 text-right">{n(v)}</td>)}<td className="px-4 text-right">{n(r.total)}</td></tr></tfoot></table></Sheet> : <Empty title={`No expenses in ${year}`} />}</>;
  }
}
