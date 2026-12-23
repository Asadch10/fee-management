import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth-forms";
import { Logo } from "@/components/brand";
import { todayIn } from "@/lib/dates";
export const metadata: Metadata = { title: "Register your school" };
export const dynamic = "force-dynamic";
export default function Register() {
  const t = todayIn("Asia/Karachi"), y = Number(t.slice(0, 4)) - (t.slice(5) < "04-01" ? 1 : 0);
  return <main className="mx-auto w-full max-w-2xl px-6 pb-24 pt-10"><div className="mb-12 flex items-center justify-between"><Link href="/"><Logo /></Link><Link className="link text-sm" href="/login">Sign in</Link></div><h1 className="text-[30px] leading-tight tracking-[-0.01em]">Register your school</h1><p className="mb-10 mt-2 max-w-[56ch] text-ink-2">Fee components, roles and document templates are set up for you. Change any of them later.</p><RegisterForm session={`${y}-${y + 1}`} /></main>;
}
