import type { Metadata } from "next";
import { FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { Figures, Money, Page, Section, Sheet } from "@/components/page";
import { formatMonth } from "@/lib/dates";
import { recoveryFilter, type Params } from "@/lib/filters";
import { classOptions, customFields } from "@/server/options";
import { pageCtx } from "@/server/request";
import { recovery } from "@/server/services/reports";
export const metadata: Metadata = { title: "Fee recovery" };
export default async function Recovery({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("reports.view"), q = await searchParams, [r, classes, fields] = await Promise.all([recovery(c, recoveryFilter(q)), classOptions(c), customFields(c, "student")]), qs = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1])).toString(), sections = classes.find((x) => x.id === q.class)?.sections ?? [], top = Math.max(1, ...r.byClass.map((b) => b.paisa));
  return <Page wide title="Fee recovery" actions={<><Button asChild variant="outline"><a href={`/api/export/recovery?${qs}`}><FileSpreadsheet strokeWidth={1.5} />Excel</a></Button><Button asChild variant="outline"><a href={`/api/pdf/defaulters/list?${qs}`} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Defaulter list PDF</a></Button></>}>
    <Filters values={q} items={[{ name: "q", label: "Name, admission no, father or contact", type: "search" }, { name: "class", label: "All classes", type: "select", options: classes.map((x) => ({ value: x.id, label: x.name })) }, ...(sections.length ? [{ name: "section", label: "All sections", type: "select" as const, options: sections.map((x) => ({ value: x.id, label: x.name })) }] : []), { name: "status", label: "Any status", type: "select", options: [{ value: "OVERDUE", label: "Overdue" }, { value: "PARTIAL", label: "Partly paid" }, { value: "UNPAID", label: "Not due yet" }] }, { name: "month", label: "Unpaid month", type: "month" }, { name: "due", label: "Due by", type: "date" }, { name: "min", label: "At least Rs", type: "money" }, ...fields.filter((x) => x.type === "dropdown" || x.type === "yesno").map((x) => ({ name: `cf_${x.id}`, label: x.label, type: "select" as const, options: (x.type === "yesno" ? ["Yes", "No"] : x.options ?? []).map((o) => ({ value: o, label: o })) }))]} />
    {r.count ? <><Figures items={[{ label: "To recover", value: <Money paisa={r.totalPaisa} />, note: "Every student in this list" }, { label: "Students", value: r.count }, { label: "From earlier months", value: <Money paisa={r.previousPaisa} />, note: "Part of the total" }]} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 2xl:grid-cols-[minmax(0,1fr)_300px]"><DataTable pageSize={100} cols={[{ key: "name", label: "Student", sub: "admissionNo" }, { key: "place", label: "Class" }, { key: "fatherName", label: "Father", sub: "contact", hideOnPhone: true }, { key: "months", label: "Unpaid months", hideOnPhone: true, sortable: false }, { key: "oldestDue", label: "Oldest due", type: "date", hideOnPhone: true }, { key: "outstandingPaisa", label: "Outstanding", type: "money" }, { key: "status", label: "Status", type: "status" }]} rows={r.rows.map((x) => ({ ...x, place: [x.className, x.section].filter(Boolean).join(" "), months: x.months.map((m) => formatMonth(m).slice(0, 3)).join(", "), href: `/students/${x.id}` }))} />
        <Section title="By class" className="2xl:order-last"><Sheet className="divide-y">{r.byClass.map((b) => <div key={b.name} className="px-4 py-3 text-sm"><div className="flex justify-between"><span>{b.name}<span className="ml-2 text-ink-3">{b.students}</span></span><Money paisa={b.paisa} /></div><div aria-hidden className="mt-2 h-1.5 rounded-sm bg-well"><div className="h-full rounded-sm bg-green" style={{ width: `${(b.paisa / top) * 100}%` }} /></div></div>)}</Sheet></Section></div></>
      : <Empty title={qs ? "Nobody matches these filters" : "Nothing to recover"} text={qs ? "Clear a filter to see more." : "Every issued challan is paid."} />}</Page>;
}
