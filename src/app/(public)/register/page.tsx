import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth-forms";
import { todayIn } from "@/lib/dates";
export const metadata: Metadata = { title: "Register your school" };
export const dynamic = "force-dynamic";
export default function Register() {
  const t = todayIn("Asia/Karachi"), y = Number(t.slice(0, 4)) - (t.slice(5) < "04-01" ? 1 : 0);
  return <RegisterForm session={`${y}-${y + 1}`} />;
}
