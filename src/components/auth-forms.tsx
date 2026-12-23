"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type FieldValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banner } from "@astryxdesign/core/Banner";
import { register as registerSchool, signIn } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { loginSchema, registerSchema } from "@/schemas";
import { Fields, Label, SchemaForm } from "./form";
export function LoginForm() {
  const router = useRouter();
  return <SchemaForm schema={loginSchema} action={signIn} submit="Sign in" defaults={{ email: "", password: "" }} onDone={() => { router.push("/dashboard"); router.refresh(); }} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "username" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} />;
}
export function RegisterForm({ session }: { session: string }) {
  const form = useForm<FieldValues>({ resolver: zodResolver(registerSchema as never) as never, defaultValues: { schoolName: "", address: "", phone: "", email: "", principalName: "", sessionName: session, timezone: "Asia/Karachi", adminEmail: "", password: "" } }), id = useId(), router = useRouter(), [logo, setLogo] = useState<File | null>(null), [error, setError] = useState(""), [busy, start] = useTransition();
  const send = form.handleSubmit((v) => start(async () => { setError(""); const d = new FormData(); for (const [k, x] of Object.entries(v)) d.set(k, String(x)); if (logo) d.set("logo", logo); const r = await registerSchool(d); if (!r.ok) { setError(r.error); window.scrollTo({ top: 0 }); for (const [k, m] of Object.entries(r.fields ?? {})) form.setError(k, { message: m }); return; } router.push("/dashboard"); router.refresh(); }));
  return <form onSubmit={send} noValidate className="space-y-8">{error && <div role="alert"><Banner status="error" title={error} /></div>}
    <section><h2 className="mb-4 text-[17px]">The school</h2>{Fields({ form, idp: id, fields: [{ name: "schoolName", label: "School name" }, { name: "address", label: "Full address", type: "textarea" }, { name: "phone", label: "Phone", type: "tel", half: true }, { name: "email", label: "School email", type: "email", half: true }, { name: "principalName", label: "Principal or owner", half: true }, { name: "sessionName", label: "Academic session", half: true }, { name: "timezone", label: "Timezone", type: "select", options: ["Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Asia/Kabul", "Europe/London"].map((x) => ({ value: x, label: x.replace("_", " ").split("/").reverse().join(", ") })), half: true }] })}<div className="mt-4"><Label htmlFor="reg-logo" optional>Logo</Label><input id="reg-logo" type="file" accept="image/png,image/jpeg" className="block w-full text-sm text-ink-2 file:mr-3 file:h-9 file:rounded-md file:border file:border-solid file:border-rule-strong file:bg-sheet file:px-3 file:text-ink" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} /><p className="mt-1 text-[13px] text-ink-3">PNG or JPG up to 1 MB. You can add it later.</p></div></section>
    <div className="perforation" aria-hidden />
    <section><h2 className="mb-4 text-[17px]">Your login</h2>{Fields({ form, idp: id, fields: [{ name: "adminEmail", label: "Your email", type: "email", half: true, autoComplete: "username" }, { name: "password", label: "Password", type: "password", half: true, hint: "At least 10 characters" }] })}</section>
    <Button size="lg" disabled={busy}>{busy ? "Setting up…" : "Register school"}</Button></form>;
}
