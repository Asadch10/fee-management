import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { Page } from "@/components/page";
import { can } from "@/server/context";
import { familyList } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Families" };
export default async function Families() {
  const c = await pageCtx("families.manage", "fees.view"), rows = await familyList(c);
  return <Page title={<>Families <span className="text-ink-3">{rows.length}</span></>}>{rows.length ? <DataTable cols={[{ key: "name", label: "Family", sub: "code" }, { key: "names", label: "Children" }, ...(can(c, "payments.view") ? [{ key: "owes", label: "Family owes", type: "money" as const }] : [])]} rows={rows} /> : <Empty title="No families linked yet" text="Open a student and link a brother or sister. The family then shows one total." />}</Page>;
}
