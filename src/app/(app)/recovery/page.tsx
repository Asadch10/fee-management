import type { Metadata } from "next";
import { FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { Figures, Money, Breakdown, Page, Section } from "@/components/page";
import { formatMonth } from "@/lib/dates";
import { recoveryFilter, type Params } from "@/lib/filters";
import { classOptions, customFields } from "@/server/options";
import { pageCtx } from "@/server/request";
import { recovery } from "@/server/services/reports";
export const metadata: Metadata = { title: "Fee recovery" };
export default async function Recovery({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("reports.view"), q = await searchParams, [r, classes, fields] = await Promise.all([recovery(c, recoveryFilter(q)), classOptions(c), customFields(c, "student")]), qs = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1])).toString(), sections = classes.find((x) => x.id === q.class)?.sections ?? [];
  return <Page title="Fee recovery" actions={<><Button asChild variant="outline"><a href={`/api/export/recovery?${qs}`}><FileSpreadsheet strokeWidth={1.5} />Excel</a></Button><Button asChild variant="outline"><a href={`/api/pdf/defaulters/list?${qs}`} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Defaulter list PDF</a></Button></>}>
    {r.count > 0 && <Figures items={[{ label: "To recover", value: <Money paisa={r.totalPaisa} />, note: "Every student in this list" }, { label: "Students", value: r.count }, { label: "From earlier months", value: <Money paisa={r.previousPaisa} />, note: "Part of the total" }]} />}
    <Filters values={q} items={[{ name: "q", label: "Search", hint: "Name, admission no, father or contact", type: "search" }, { name: "class", label: "Class", empty: "All classes", type: "select", options: classes.map((x) => ({ value: x.id, label: x.name })) }, ...(sections.length ? [{ name: "section", label: "Section", empty: "All sections", type: "select" as const, options: sections.map((x) => ({ value: x.id, label: x.name })) }] : []), { name: "status", label: "Status", type: "select", options: [{ value: "OVERDUE", label: "Overdue" }, { value: "PARTIAL", label: "Partly paid" }, { value: "UNPAID", label: "Not due yet" }] }, { name: "month", label: "Unpaid month", type: "month" }, { name: "due", label: "Due by", type: "date" }, { name: "min", label: "Owes at least", hint: "Rs", type: "money" }, ...fields.filter((x) => x.type === "dropdown" || x.type === "yesno").map((x) => ({ name: `cf_${x.id}`, label: x.label, type: "select" as const, options: (x.type === "yesno" ? ["Yes", "No"] : x.options ?? []).map((o) => ({ value: o, label: o })) }))]} />
    {r.count ? <><DataTable pageSize={100} cols={[{ key: "name", label: "Student", sub: "admissionNo" }, { key: "place", label: "Class" }, { key: "fatherName", label: "Father", sub: "contact", hideOnPhone: true }, { key: "months", label: "Unpaid months", hideOnPhone: true, sortable: false }, { key: "oldestDue", label: "Oldest due", type: "date", hideOnPhone: true }, { key: "outstandingPaisa", label: "Outstanding", type: "money" }, { key: "status", label: "Status", type: "status" }]} rows={r.rows.map((x) => ({ ...x, place: [x.className, x.section].filter(Boolean).join(" "), months: x.months.map((m) => formatMonth(m).slice(0, 3)).join(", "), href: `/students/${x.id}` }))} />
        <Section title="Owed by class" className="mt-10"><Breakdown rows={r.byClass.map((b) => ({ name: b.name, note: `${b.students} ${b.students === 1 ? "student" : "students"}`, paisa: b.paisa }))} /></Section></>
      : <Empty title={qs ? "Nobody matches these filters" : "Nothing to recover"} text={qs ? "Clear a filter to see more." : "Every issued challan is paid."} />}</Page>;
}
