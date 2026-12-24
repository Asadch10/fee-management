import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { Page, Sheet } from "@/components/page";
import { actionLabel } from "@/lib/activity";
import { formatInstant } from "@/lib/dates";
import type { Params } from "@/lib/filters";
import { auditList } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Audit log" };
const SIZE = 50, show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v, null, 2)), cap = (t: string) => t[0].toUpperCase() + t.slice(1);
export default async function Audit({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("audit.view"), q = await searchParams, page = Math.max(1, Number(q.page) || 1), { rows, total, kinds } = await auditList(c, q, SIZE, (page - 1) * SIZE), link = (n: number) => `/audit?${new URLSearchParams({ ...(q as Record<string, string>), page: String(n) })}`;
  return <Page title={<>Audit log <span className="text-ink-3">{total}</span></>}><Filters values={q} items={[{ name: "q", label: "Search", hint: "What, who or why", type: "search" }, { name: "entity", label: "About", empty: "Everything", type: "select", options: kinds.map((k) => ({ value: k, label: cap(k) })) }, { name: "from", label: "Since", type: "date" }]} />
    {rows.length ? <Sheet className="divide-y">{rows.map((a) => <details key={a.id} className="group"><summary className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-sm hover:bg-well"><span className="w-40 text-ink-3">{formatInstant(a.createdAt, c.school.timezone)}</span><span className="w-44">{actionLabel(a.action)}</span><span className="min-w-0 flex-1">{a.label}{a.reason && <span className="text-ink-3">: {a.reason}</span>}</span><span className="text-ink-3">{a.userName}</span></summary><div className="grid gap-4 border-t bg-well px-5 py-4 text-[13px] md:grid-cols-2">{([["Before", a.oldValue], ["After", a.newValue]] as const).map(([k, v]) => <div key={k} className="min-w-0"><p className="mb-1 text-ink-3">{k}</p>{v === null ? <p className="text-ink-3">Nothing recorded</p> : <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans">{show(v)}</pre>}</div>)}</div></details>)}</Sheet> : <Empty title="No entries match" />}
    {total > SIZE && <nav aria-label="Pages" className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-3">Page {page} of {Math.ceil(total / SIZE)}{page > 1 && <Button asChild variant="outline" size="sm"><Link href={link(page - 1)}>Previous</Link></Button>}{page * SIZE < total && <Button asChild variant="outline" size="sm"><Link href={link(page + 1)}>Next</Link></Button>}</nav>}</Page>;
}
