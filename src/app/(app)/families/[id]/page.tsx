import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { FormDialog } from "@/components/forms";
import { Figures, Money, Page, Section } from "@/components/page";
import { can } from "@/server/context";
import { familyProfile } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Family" };
export default async function Family({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("families.manage", "fees.view"), { id } = await params, { fam, kids, payments, others } = await found(familyProfile(c, id)), pays = can(c, "payments.view");
  return <Page title={<>{fam.name}<span className="ml-3 text-base text-ink-3">{fam.code}</span></>} back={{ href: "/families", label: "Families" }} actions={others.length > 0 && <FormDialog form="merge" label="Merge into another family" text="Every child here moves to the family you choose. The move is kept in each child's link history." options={{ families: others }} defaults={{ fromFamilyId: id, intoFamilyId: "", reason: "" }} />}>
    <Figures items={[{ label: "Children", value: kids.length }, { label: "Family monthly fee", value: <Money paisa={kids.filter((k) => k.status === "active").reduce((a, k) => a + k.fee, 0)} />, note: "Active children, after discounts" }, ...(pays ? [{ label: "Family owes", value: <Money paisa={kids.reduce((a, k) => a + k.owes, 0)} /> }] : [])]} />
    <Section title="Children"><DataTable cols={[{ key: "name", label: "Child", sub: "code" }, { key: "className", label: "Class" }, { key: "fee", label: "Fee", type: "money" }, { key: "off", label: "Discount", type: "money" }, ...(pays ? [{ key: "owes", label: "Owes", type: "money" as const }] : []), { key: "status", label: "Status", type: "status" }]} rows={kids} /></Section>
    {payments.length > 0 && <Section title="Payments"><DataTable cols={[{ key: "date", label: "Date", type: "date" }, { key: "name", label: "Child" }, { key: "receiptNo", label: "Receipt" }, { key: "amount", label: "Amount", type: "money" }, { key: "state", label: "Status", type: "status" }]} rows={payments} /></Section>}
  </Page>;
}
