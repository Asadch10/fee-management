import type { Metadata } from "next";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { FormDialog } from "@/components/forms";
import { Money, Page, Section, Sheet } from "@/components/page";
import { range, type Params } from "@/lib/filters";
import { can } from "@/server/context";
import { moneyOptions } from "@/server/queries";
import { pageCtx } from "@/server/request";
import { accountBalances, cashbookEntries } from "@/server/services/reports";
export const metadata: Metadata = { title: "Cashbook" };
export default async function Cashbook({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("cashbook.view"), q = await searchParams, { from, to, month } = range(q, c.today), [bal, rows, o] = await Promise.all([accountBalances(c, from, to), cashbookEntries(c, from, to, q.account || undefined, q.q), moneyOptions(c)]), manage = can(c, "cashbook.manage");
  return <Page title="Cashbook" actions={<><Button asChild variant="outline"><a href={`/api/export/cashbook?${new URLSearchParams({ from, to, ...(q.account ? { account: q.account } : {}), ...(q.q ? { q: q.q } : {}) })}`}><FileSpreadsheet strokeWidth={1.5} />Excel</a></Button>{manage && o.unopened.length > 0 && <FormDialog form="opening" label="Set opening balance" text="What was in the account before you started using Maktab. It can be set once." options={{ accounts: o.unopened }} defaults={{ accountId: o.unopened[0].value, amountPaisa: "", date: c.today }} />}{manage && <FormDialog form="transfer" label="Move money" variant="default" text="Between accounts, or into and out of the school, such as a bank deposit or an owner's withdrawal." options={{ accounts: o.accounts }} defaults={{ fromAccountId: "", toAccountId: "", amountPaisa: "", date: c.today, note: "" }} />}</>}>
    <Sheet className="mb-4 overflow-x-auto"><table className="tabular w-full text-sm"><thead><tr className="border-b text-ink-3">{["Account", "Opening", "Money in", "Money out", "Closing"].map((h, i) => <th key={h} className={`px-4 py-3 font-normal ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{bal.map((a) => <tr key={a.id} className="border-b last:border-0"><th className="px-4 py-3 text-left font-normal">{a.name}</th><td className="px-4 text-right"><Money paisa={a.openingPaisa} /></td><td className="px-4 text-right"><Money paisa={a.inPaisa} /></td><td className="px-4 text-right"><Money paisa={a.outPaisa} /></td><td className="px-4 text-right text-[17px]"><Money paisa={a.closingPaisa} /></td></tr>)}</tbody></table></Sheet>
    <Filters values={{ ...q, month: month || undefined }} items={[{ name: "q", label: "Search", hint: "Description, such as a name or category", type: "search" }, { name: "month", label: "Month", type: "month", keep: true }, { name: "account", label: "Account", empty: "All accounts", type: "select", options: o.accounts }]} />
    {rows.length ? <DataTable cols={[{ key: "date", label: "Date", type: "date" }, { key: "description", label: "Description" }, { key: "account", label: "Account", hideOnPhone: true }, { key: "in", label: "In", type: "money" }, { key: "out", label: "Out", type: "money" }]} rows={rows.map((r) => ({ id: r.id, date: r.date, description: r.description, account: r.account, in: r.amountPaisa > 0 ? r.amountPaisa : null, out: r.amountPaisa < 0 ? -r.amountPaisa : null }))} /> : <Empty title="No entries in this period" text="Fee payments, salaries, expenses and transfers are written here as they happen." />}</Page>;
}
