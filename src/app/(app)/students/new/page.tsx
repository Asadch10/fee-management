import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/empty";
import { Page } from "@/components/page";
import { StudentForm } from "@/components/student-form";
import { can } from "@/server/context";
import { classOptions, customFields, customOption, feeOptions } from "@/server/options";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Admit student" };
export default async function New({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const c = await pageCtx("students.manage"), q = await searchParams, [classes, fees, custom] = await Promise.all([classOptions(c), feeOptions(c), customFields(c, "student")]);
  return <Page title="Admit student" back={{ href: "/students", label: "Students" }}>{classes.length ? <StudentForm classes={classes} fees={fees} custom={custom.map(customOption)} canFamily={can(c, "families.manage")} defaults={{ name: "", gender: "female", dob: "", admissionDate: c.today, admissionNo: "", address: "", photoKey: null, father: { name: "", phone: "", cnic: "" }, mother: { name: "", phone: "" }, emergency: { name: "", phone: "" }, guardianAddress: "", classId: q.class ?? "", sectionId: "", classAdmissionDate: "", custom: Object.fromEntries(custom.map((f) => [f.id, ""])) }} /> : <Empty title="Add a class first" text="A student is admitted into a class of the active session." action={<Button asChild><Link href="/settings?tab=classes">Add a class</Link></Button>} />}</Page>;
}
