import type { Metadata } from "next";
import { Page } from "@/components/page";
import { StudentForm } from "@/components/student-form";
import { classOptions, customFields, customOption } from "@/server/options";
import { found, pageCtx } from "@/server/request";
import { guardiansOf, studentFor } from "@/server/services/students";
export const metadata: Metadata = { title: "Edit student" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("students.manage"), { id } = await params, st = await found(studentFor(c, id)), [classes, custom, g] = await Promise.all([classOptions(c), customFields(c, "student"), guardiansOf(c, id)]), of = (r: string) => { const x = g.find((y) => y.relation === r); return { name: x?.name ?? "", phone: x?.phone ?? "" }; };
  return <Page title={`Edit ${st.name}`} back={{ href: `/students/${id}`, label: st.name }}><StudentForm id={id} classes={classes} custom={custom.map(customOption)} canFamily={false} defaults={{ name: st.name, gender: st.gender, dob: st.dob ?? "", admissionDate: st.admissionDate, admissionNo: st.admissionNo, address: st.address ?? "", photoKey: st.photoKey, father: { ...of("father"), cnic: "" }, mother: of("mother"), emergency: of("emergency"), guardianAddress: g.find((x) => x.relation === "father")?.address ?? "", classId: st.classId, sectionId: st.sectionId ?? "", classAdmissionDate: st.classAdmissionDate ?? "", custom: { ...Object.fromEntries(custom.map((f) => [f.id, ""])), ...st.custom } }} /></Page>;
}
