import type { Metadata } from "next";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Money, Page, Section, Sheet } from "@/components/page";
import { StatementRange } from "@/components/statement-range";
import { formatDate, formatMonth } from "@/lib/dates";
import { range, type Params } from "@/lib/filters";
import { pageCtx } from "@/server/request";
import { statement } from "@/server/services/reports";
export const metadata: Metadata = { title: "Financial statement" };
const Rows = ({ rows, total }: { rows: [string, number, string?][]; total?: [string, number] }) => <dl>{rows.map(([k, v, note]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b px-5 py-3 last:border-0"><dt className="text-ink-2">{k}{note && <span className="block text-[13px] text-ink-3">{note}</span>}</dt><dd><Money paisa={v} /></dd></div>)}{total && <div className="flex justify-between border-t border-rule-strong px-5 py-3 font-medium"><dt>{total[0]}</dt><dd><Money paisa={total[1]} /></dd></div>}</dl>;
export default async function Statement({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("reports.view"), { from, to, month } = range(await searchParams, c.today), d = await statement(c, from, to), qs = `from=${from}&to=${to}`;
  return <Page title={month ? `Statement for ${formatMonth(month)}` : `Statement, ${formatDate(from)} to ${formatDate(to)}`} actions={<><Button asChild variant="outline"><a href={`/api/export/statement?${qs}`}><FileSpreadsheet strokeWidth={1.5} />Excel</a></Button><Button asChild><a href={`/api/pdf/statement/period?${qs}`} target="_blank" rel="noreferrer"><FileDown strokeWidth={1.5} />PDF</a></Button></>}>
    <StatementRange key={qs} month={month} from={from} to={to} />
    <div className="grid gap-x-8 lg:grid-cols-2"><Section title="Fees"><Sheet><Rows rows={[["Billed", d.billedPaisa, "Challans issued in the period, less voids"], ["Received", d.receivedPaisa, "Payments in the period, less reversals"], ["Received on part-paid challans", d.partialPaisa, `${d.partialCount} still open at the end`], ["Outstanding at period end", d.outstandingPaisa]]} /></Sheet></Section>
      <Section title="Salaries"><Sheet><Rows rows={[["Paid", d.salariesPaidPaisa], ["Pending", d.salariesPendingPaisa, "Prepared but not paid by the end"]]} /></Sheet></Section></div>
    <Section title="Expenses"><Sheet>{d.expenses.length ? <Rows rows={d.expenses.map((e) => [e.name, e.amountPaisa])} total={["Total expenses", d.expensesPaisa]} /> : <p className="px-5 py-4 text-sm text-ink-3">No expenses in this period</p>}</Sheet></Section>
    <Section title="Accounts"><Sheet className="overflow-x-auto"><table className="tabular w-full"><thead><tr className="border-b text-sm text-ink-3">{["Account", "Opening", "Money in", "Money out", "Closing"].map((h, i) => <th key={h} className={`px-5 py-3 font-normal ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{d.accounts.map((a) => <tr key={a.name} className="border-b"><th className="px-5 py-3 text-left font-normal">{a.name}</th>{[a.openingPaisa, a.inPaisa, a.outPaisa, a.closingPaisa].map((v, i) => <td key={i} className="px-5 text-right"><Money paisa={v} /></td>)}</tr>)}</tbody><tfoot><tr><th colSpan={4} className="px-5 py-4 text-left font-medium">Net cash movement</th><td className="px-5 text-right text-[19px]"><Money paisa={d.netPaisa} /></td></tr></tfoot></table></Sheet></Section></Page>;
}
