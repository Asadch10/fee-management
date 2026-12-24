import type { Metadata } from "next";
import { Filters } from "@/components/filters";
import { matches, type Params } from "@/lib/filters";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Page } from "@/components/page";
import { can } from "@/server/context";
import { familyList } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Families" };
export default async function Families({ searchParams }: { searchParams: Promise<Params> }) {
  const c = await pageCtx("families.manage", "fees.view"), q = await searchParams, all = await familyList(c), rows = q.q ? all.filter((r) => matches(q.q!, r.name, r.code, r.names)) : all;
  return <Page title={<>Families <span className="text-ink-3">{rows.length}</span></>}>{all.length > 0 && <Filters values={q} items={[{ name: "q", label: "Search", hint: "Family, child or family ID", type: "search" }]} />}{rows.length ? <DataTable cols={[{ key: "name", label: "Family", sub: "code" }, { key: "names", label: "Children" }, ...(can(c, "payments.view") ? [{ key: "owes", label: "Family owes", type: "money" as const }] : [])]} rows={rows} /> : all.length ? <Empty title="No family matches" text="Try a shorter name, or clear the search." /> : <Empty title="No families linked yet" text="Open a student and link a brother or sister. The family then shows one total." />}</Page>;
}
