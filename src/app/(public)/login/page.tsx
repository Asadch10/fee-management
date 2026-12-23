import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { AuthShell, SAMPLE_SCHOOL } from "@/components/auth-shell";
import { getUser } from "@/server/request";
export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Login() {
  if (await getUser()) redirect("/dashboard");
  return <AuthShell title="Sign in to your school" text="Use the email and password for your school" other={<>New here? <Link className="link ml-1" href="/register">Register your school</Link></>} asideTitle="Every challan has its place in the books" asideText="One copy goes home with the child, and two stay with the school." school={SAMPLE_SCHOOL}><LoginForm /></AuthShell>;
}
