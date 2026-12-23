import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { setSchoolStatus } from "@/app/actions";
import { Logo } from "@/components/brand";
import { DataTable } from "@/components/data-table";
import { Empty } from "@/components/empty";
import { ActionButton } from "@/components/form";
import { Page } from "@/components/page";
import { SignOut } from "@/components/sign-out";
import { todayIn } from "@/lib/dates";
import { getEnv, getUser, isSuper } from "@/server/request";
import { platformSchools } from "@/server/services/schools";
export const metadata: Metadata = { title: "Schools" };
export const dynamic = "force-dynamic";
export default async function Platform() {
  const u = await getUser(); if (!u) redirect("/login"); if (!isSuper(u)) redirect("/dashboard");
  const rows = await platformSchools((await getEnv()).orm);
  return <><header className="flex h-16 items-center justify-between border-b bg-sheet px-6"><Logo /><SignOut /></header><Page title={<>Schools <span className="text-ink-3">{rows.length}</span></>}><p className="-mt-3 mb-6 text-ink-2">Counts and status only. A school's financial records are not visible here.</p>{rows.length ? <DataTable cols={[{ key: "name", label: "School", sub: "code" }, { key: "email", label: "Contact", sub: "phone", hideOnPhone: true }, { key: "students", label: "Students" }, { key: "users", label: "Users" }, { key: "since", label: "Registered", type: "date", hideOnPhone: true }, { key: "status", label: "Status", type: "status" }, { key: "act", label: "", type: "node" }]} rows={rows.map((r) => ({ id: r.id, name: r.name, code: r.code, email: r.email, phone: r.phone, students: r.students, users: r.users, since: todayIn("Asia/Karachi", r.createdAt), status: r.status, act: r.status === "active" ? <ActionButton action={setSchoolStatus} input={{ id: r.id, status: "suspended" }} label="Suspend" size="sm" variant="ghost" text={`Everyone at ${r.name} loses access until you restore it. Nothing is deleted.`} reason done="School suspended" /> : <ActionButton action={setSchoolStatus} input={{ id: r.id, status: "active" }} label="Restore" size="sm" variant="outline" reason done="School restored" /> }))} /> : <Empty title="No schools yet" />}</Page></>;
}
