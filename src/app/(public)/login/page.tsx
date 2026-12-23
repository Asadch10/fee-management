import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { Logo } from "@/components/brand";
import { getUser } from "@/server/request";
export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Login() {
  if (await getUser()) redirect("/dashboard");
  return <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 py-12"><Link href="/" className="mb-10 w-fit"><Logo /></Link><h1 className="mb-6 text-[26px]">Sign in to your school</h1><LoginForm /><div className="perforation my-8" aria-hidden /><p className="text-sm text-ink-2">New here? <Link className="link" href="/register">Register your school</Link></p></main>;
}
