"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type FieldValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ImagePlus } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { register as registerSchool, signIn } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { loginSchema, registerSchema } from "@/schemas";
import { AuthShell } from "./auth-shell";
import { Fields, SchemaForm } from "./form";
export function LoginForm() {
  const router = useRouter();
  return <div className="[&_button[type=submit]]:h-12 [&_button[type=submit]]:w-full [&_button[type=submit]]:text-[15px]"><SchemaForm schema={loginSchema} action={signIn} submit="Sign in" busyLabel="Signing in…" defaults={{ email: "", password: "" }} onDone={() => { router.push("/dashboard"); router.refresh(); }} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "username" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} /></div>;
}
const SCHOOL = ["schoolName", "address", "phone", "email", "sessionName", "timezone"], ZONES = ["Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Asia/Kabul", "Europe/London"].map((x) => ({ value: x, label: `${x.split("/")[1]} time` }));
/** Two short steps. The challan beside them is filled in from what has been typed so far. */
export function RegisterForm({ session }: { session: string }) {
  const form = useForm<FieldValues>({ resolver: zodResolver(registerSchema as never) as never, defaultValues: { schoolName: "", address: "", phone: "", email: "", principalName: "", sessionName: session, timezone: "Asia/Karachi", adminEmail: "", password: "" } });
  const id = useId(), router = useRouter(), [step, setStep] = useState(0), [more, setMore] = useState(false), [logo, setLogo] = useState<{ file: File; url: string } | null>(null), [error, setError] = useState(""), [busy, start] = useTransition(), first = useRef(true), box = useRef<HTMLFormElement>(null);
  const v = useDeferredValue(form.watch());
  useEffect(() => { if (first.current) { first.current = false; return; } window.scrollTo({ top: 0 }); box.current?.querySelector<HTMLInputElement>("input:not([type=file])")?.focus({ preventScroll: true }); }, [step]);
  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url); }, [logo]);
  const pick = (f?: File) => { if (!f) return; if (f.size > 1024 * 1024) return setError("That logo is over 1 MB. Choose a smaller one."); setError(""); setLogo({ file: f, url: URL.createObjectURL(f) }); };
  const send = form.handleSubmit((x) => start(async () => {
    setError(""); const d = new FormData(); for (const [k, y] of Object.entries(x)) d.set(k, String(y)); if (logo) d.set("logo", logo.file);
    const r = await registerSchool(d);
    if (!r.ok) { const bad = Object.entries(r.fields ?? {}); setError(r.error); if (bad.some(([k]) => SCHOOL.includes(k))) setStep(0); for (const [k, m] of bad) form.setError(k, { message: m }); return; }
    router.push("/dashboard"); router.refresh();
  }));
  const next = async () => { if (await form.trigger(SCHOOL, { shouldFocus: true })) { setError(""); setStep(1); } else if (form.formState.errors.sessionName) setMore(true); };
  return <AuthShell title={step ? "Now your own login" : "Register your school"} text={step ? "You will be the owner. Add the accountant and other staff later." : "These details go on your challans and receipts. You can change them any time."} other={<>Have a login? <Link className="link ml-1" href="/login">Sign in</Link></>}
    asideTitle="Your challan, as you type" asideText="The student, the fees and the dates here are a sample. Yours come from your own records." school={{ name: v.schoolName || "Your school's name", address: v.address || "Address", phone: v.phone || "Phone number", email: v.email || "", logoKey: logo?.url ?? null, signatureKey: null }}>
    <form ref={box} noValidate className="space-y-5" onChange={(e) => { const n = (e.target as unknown as HTMLInputElement).name; if (n && form.getFieldState(n).error) void form.trigger(n); }} onSubmit={(e) => { if (step) return send(e); e.preventDefault(); void next(); }}>
      <div><p className="text-sm text-ink-3">Step {step + 1} of 2</p><div aria-hidden className="mt-2 grid grid-cols-2 gap-2">{[0, 1].map((i) => <span key={i} className={`h-1 rounded-sm transition-colors ${i <= step ? "bg-green" : "bg-rule"}`} />)}</div></div>
      {error && <div role="alert"><Banner status="error" title={error} /></div>}
      {step ? <Fields key="you" form={form} idp={id} fields={[{ name: "principalName", label: "Principal or owner", autoComplete: "name" }, { name: "adminEmail", label: "Your email", type: "email", autoComplete: "username", hint: "You sign in with this" }, { name: "password", label: "Password", type: "password", hint: "At least 10 characters" }]} />
        : <><Fields key="school" form={form} idp={id} fields={[{ name: "schoolName", label: "School name", autoComplete: "organization" }, { name: "address", label: "Full address", autoComplete: "street-address" }, { name: "phone", label: "Phone", type: "tel", half: true, autoComplete: "tel" }, { name: "email", label: "School email", type: "email", half: true, autoComplete: "email" }]} />
          <label className="flex min-h-16 cursor-pointer items-center gap-4 rounded-md border border-dashed border-rule-strong px-4 py-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green hover:bg-well">{logo ? <img src={logo.url} alt="" className="size-10 object-contain" /> : <ImagePlus aria-hidden className="size-5 text-ink-3" strokeWidth={1.5} />}<span className="min-w-0"><span className="block truncate text-sm">{logo ? logo.file.name : "Add your logo"}</span><span className="block text-[13px] text-ink-3">{logo ? "Choose a different one" : "PNG or JPG up to 1 MB, or add it later"}</span></span><input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></label>
          {more ? <Fields key="session" form={form} idp={id} fields={[{ name: "sessionName", label: "Academic session", half: true }, { name: "timezone", label: "Time zone", type: "select", options: ZONES, half: true }]} /> : <p className="text-sm text-ink-2">Session {form.getValues("sessionName")}, {ZONES.find((z) => z.value === form.getValues("timezone"))?.label} <button type="button" className="link ml-1" onClick={() => setMore(true)}>Change</button></p>}</>}
      <div className="flex gap-3 pt-1">{step > 0 && <Button type="button" variant="outline" className="h-12 px-5" disabled={busy} onClick={() => setStep(0)}><ArrowLeft strokeWidth={1.5} />Back</Button>}<Button type="submit" disabled={busy} className="h-12 flex-1 text-[15px]">{busy ? "Setting up your school…" : step ? "Register school" : "Continue"}</Button></div>
    </form></AuthShell>;
}
