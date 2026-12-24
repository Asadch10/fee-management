import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Filters } from "@/components/filters";
import { Page } from "@/components/page";
import { recoveryFilter, type Params } from "@/lib/filters";
import { can } from "@/server/context";
import { classOptions, customFields } from "@/server/options";
import { pageCtx } from "@/server/request";
import { balances } from "@/server/services/challans";
import { searchStudents } from "@/server/services/students";
export const metadata: Metadata = { title: "Students" };
const SIZE = 50;
export default async function Students({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("students.view"), q = await searchParams, page = Math.max(1, Number(q.page) || 1), f = recoveryFilter(q);
  const [{ rows, total }, classes, fields] = await Promise.all([searchStudents(c, { q: q.q, classId: q.class, sectionId: q.section, status: q.status || "active", custom: f.custom, limit: SIZE, offset: (page - 1) * SIZE }), classOptions(c), customFields(c, "student")]);
  const money = can(c, "payments.view"), bal = money ? await balances(c, rows.map((r) => r.id)) : new Map<string, number>(), chosen = classes.find((x) => x.id === q.class), manage = can(c, "students.manage"), filtered = Object.keys(q).some((k) => k !== "page" && q[k]);
  const link = (n: number) => `/students?${new URLSearchParams({ ...(q as Record<string, string>), page: String(n) })}`;
  return (
    <Page title={<>Students <span className="text-ink-3">{total}</span></>} actions={manage && <Button asChild><Link href="/students/new">Admit student</Link></Button>}>
      <Filters values={q} items={[{ name: "q", label: "Search", hint: "Name, admission no, father, CNIC or contact", type: "search" }, { name: "class", label: "Class", empty: "All classes", type: "select", options: classes.map((x) => ({ value: x.id, label: x.name })) }, ...(chosen?.sections.length ? [{ name: "section", label: "Section", empty: "All sections", type: "select" as const, options: chosen.sections.map((x) => ({ value: x.id, label: x.name })) }] : []), { name: "status", label: "Status", type: "select", empty: "Active", options: [{ value: "inactive", label: "Inactive" }, { value: "graduated", label: "Graduated" }, { value: "all", label: "Everyone" }] }, ...fields.filter((x) => x.type === "dropdown" || x.type === "yesno").map((x) => ({ name: `cf_${x.id}`, label: x.label, type: "select" as const, options: (x.type === "yesno" ? ["Yes", "No"] : x.options ?? []).map((o) => ({ value: o, label: o })) }))]} />
      {rows.length ? <DataTable cols={[{ key: "name", label: "Student", type: "person", sub: "code", photo: "photoKey" }, { key: "admissionNo", label: "Admission no", hideOnPhone: true }, { key: "place", label: "Class" }, { key: "fatherName", label: "Father", sub: "contact", hideOnPhone: true }, ...(money ? [{ key: "owes", label: "Owes", type: "money" as const }] : []), ...(q.status ? [{ key: "status", label: "Status", type: "status" as const }] : [])]} rows={rows.map((r) => ({ ...r, contact: c.role.key === "teacher" ? null : r.contact, place: [r.className, r.section].filter(Boolean).join(" "), owes: bal.get(r.id) ?? 0, href: `/students/${r.id}` }))} />
        : filtered ? <Empty title="No student matches" text="Try a shorter name, or clear a filter." /> : <Empty title="No students yet" text={c.role.key === "teacher" ? "You will see your class here once you are set as its class teacher." : "Admit the first student to start billing."} action={manage && <Button asChild><Link href="/students/new">Admit student</Link></Button>} />}
      {total > SIZE && <nav aria-label="Pages" className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-3">Page {page} of {Math.ceil(total / SIZE)}{page > 1 && <Button asChild variant="outline" size="sm"><Link href={link(page - 1)}>Previous</Link></Button>}{page * SIZE < total && <Button asChild variant="outline" size="sm"><Link href={link(page + 1)}>Next</Link></Button>}</nav>}
    </Page>
  );
}
