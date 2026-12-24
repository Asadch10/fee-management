import type { Metadata } from "next";
import { Page } from "@/components/page";
import { StaffForm } from "@/components/staff-form";
import { customOption } from "@/server/options";
import { staffOptions } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Add staff member" };
export default async function New() {
  const c = await pageCtx("staff.manage"), o = await staffOptions(c);
  return <Page title="Add staff member" back={{ href: "/staff", label: "Staff and salaries" }}><StaffForm designations={o.designations} methods={o.methods} custom={o.fields.map(customOption)} defaults={{ name: "", phone: "", cnic: "", designationId: "", newDesignation: "", joiningDate: c.today, salaryPaisa: "", methodId: "", status: "active", photoKey: null, payItems: [], custom: Object.fromEntries(o.fields.map((f) => [f.id, ""])) }} /></Page>;
}
