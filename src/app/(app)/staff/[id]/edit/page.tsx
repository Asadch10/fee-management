import type { Metadata } from "next";
import { Page } from "@/components/page";
import { StaffForm } from "@/components/staff-form";
import { toRupeesInput } from "@/lib/money";
import { customOption } from "@/server/options";
import { staffDetail, staffOptions } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Edit staff member" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("staff.manage"), { id } = await params, [{ m }, o] = await found(Promise.all([staffDetail(c, id), staffOptions(c)]));
  return <Page title={`Edit ${m.name}`} back={{ href: `/staff/${id}`, label: m.name }}><StaffForm id={id} designations={o.designations} methods={o.methods} custom={o.fields.map(customOption)} defaults={{ name: m.name, phone: m.phone ?? "", cnic: "", designationId: m.designationId ?? "", newDesignation: "", joiningDate: m.joiningDate, salaryPaisa: toRupeesInput(m.salaryPaisa), methodId: m.methodId ?? "", status: m.status, photoKey: m.photoKey, payItems: m.payItems.map((x) => ({ ...x, amountPaisa: toRupeesInput(x.amountPaisa) })), custom: { ...Object.fromEntries(o.fields.map((f) => [f.id, ""])), ...m.custom } }} /></Page>;
}
