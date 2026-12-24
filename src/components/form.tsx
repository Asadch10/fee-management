"use client";
import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type FieldValues, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { Paperclip, UserRound } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import type { Result } from "@/server/action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; group?: string };
export type FieldDef = { name: string; label: string; type?: "text" | "email" | "password" | "tel" | "money" | "percent" | "number" | "date" | "month" | "textarea" | "select" | "switch" | "file"; options?: Option[]; empty?: string; hint?: string; half?: boolean; upload?: string; show?: (v: Record<string, unknown>) => boolean; optional?: boolean; autoComplete?: string };
type Values = Record<string, unknown>;
const at = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);

export function Label({ htmlFor, children, optional }: { htmlFor?: string; children: React.ReactNode; optional?: boolean }) { return <label htmlFor={htmlFor} className="mb-1.5 block text-sm text-ink-2">{children}{optional && <span className="text-ink-3"> (optional)</span>}</label>; }
export function Select({ options, empty, className, ...p }: Omit<React.ComponentProps<"select">, "size"> & { options: Option[]; empty?: string }) {
  const groups = [...new Set(options.map((o) => o.group))];
  return <div className={cn("[&>div]:w-full", className)}><NativeSelect {...p}>{empty !== undefined && <option value="">{empty}</option>}{groups.map((g) => { const items = options.filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>); return g ? <optgroup key={g} label={g}>{items}</optgroup> : items; })}</NativeSelect></div>;
}
/** Sends the file straight away and hands back its stored id. Warns when the same file is already proof of another payment. */
export function Upload({ id, kind, onDone, value = "id", label = "Choose file", accept }: { id?: string; kind: string; onDone: (v: string | null, name: string) => void; value?: "id" | "key"; label?: string; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [name, setName] = useState(""), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  async function send(f: File) {
    setBusy(true); setNote(null);
    try {
      const d = new FormData(); d.set("file", f); d.set("kind", kind);
      const r = (await (await fetch("/api/upload", { method: "POST", body: d })).json()) as Result<{ id: string; key: string; warning: string | null }>;
      if (!r.ok) { setNote({ bad: true, text: r.error }); onDone(null, ""); setName(""); } else { setName(f.name); onDone(r.data[value], f.name); if (r.data.warning) setNote({ bad: true, text: `${r.data.warning}. Check before you continue.` }); }
    } catch { setNote({ bad: true, text: "The upload failed. Check your connection and try again." }); } finally { setBusy(false); }
  }
  return <div><input ref={ref} id={id} type="file" className="sr-only" accept={accept ?? (kind === "proof" || kind === "receipt" ? "image/png,image/jpeg,application/pdf" : "image/png,image/jpeg")} onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
    <Button type="button" variant="outline" className="w-full justify-start font-normal" disabled={busy} onClick={() => ref.current?.click()}><Paperclip strokeWidth={1.5} /><span className="truncate">{busy ? "Uploading…" : name || label}</span></Button>
    {note && <p role="alert" className="mt-1 text-[13px] text-red">{note.text}</p>}</div>;
}
/** One titled part of a long form: what it is about on the left, its fields on the right. */
export const Block = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => <section className="grid gap-x-10 gap-y-4 border-t py-8 first:border-t-0 first:pt-0 lg:grid-cols-[220px_minmax(0,1fr)]"><div><h2 className="text-[17px]">{title}</h2>{hint && <p className="mt-1 text-sm text-ink-3">{hint}</p>}</div><div className="min-w-0">{children}</div></section>;
/** Shows the picture as soon as it is uploaded, so the wrong one is noticed before saving. */
function Photo({ id, value, set }: { id: string; value: string | null; set: (v: string | null) => void }) {
  return <div className="flex items-center gap-4"><span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-well text-ink-3">{value ? <img src={`/api/files/${value}`} alt="The chosen photo" className="size-full object-cover" /> : <UserRound className="size-7" strokeWidth={1.25} />}</span><div className="w-56 max-w-full"><Upload id={id} kind="photo" value="key" label={value ? "Change photo" : "Choose photo"} onDone={(v) => v && set(v)} />{value ? <button type="button" className="mt-1.5 text-[13px] text-ink-3 underline-offset-3 hover:text-ink hover:underline" onClick={() => set(null)}>Remove photo</button> : <p className="mt-1.5 text-[13px] text-ink-3">PNG or JPG</p>}</div></div>;
}
function Secret(p: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false);
  return <div className="relative"><Input {...p} type={show ? "text" : "password"} className="pr-16" /><button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 rounded-md px-4 text-sm text-ink-2 hover:text-ink">{show ? "Hide" : "Show"}</button></div>;
}
export function Fields({ form, fields, idp }: { form: UseFormReturn<FieldValues>; fields: FieldDef[]; idp: string }) {
  const v = form.watch() as Values;
  return <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">{fields.filter((f) => !f.show || f.show(v)).map((f) => {
    const id = `${idp}-${f.name}`, err = at(form.formState.errors, f.name) as { message?: string } | undefined, reg = form.register(f.name), aria = { id, "aria-invalid": !!err, "aria-describedby": err || f.hint ? `${id}-n` : undefined };
    const note = (err?.message || f.hint) && <p id={`${id}-n`} className={cn("mt-1 text-[13px]", err ? "text-red" : "text-ink-3")}>{err?.message ?? f.hint}</p>;
    if (f.type === "switch") return <div key={f.name} className="sm:col-span-2"><div className="flex items-center gap-3"><Switch id={id} checked={!!at(v, f.name)} onCheckedChange={(x) => form.setValue(f.name, x, { shouldDirty: true })} /><label htmlFor={id} className="text-sm">{f.label}</label></div>{note}</div>;
    return <div key={f.name} className={cn("min-w-0", !f.half && "sm:col-span-2")}><Label htmlFor={id} optional={f.optional}>{f.label}</Label>
      {f.type === "select" ? <Select {...reg} {...aria} options={f.options ?? []} empty={f.empty} />
        : f.type === "textarea" ? <Textarea rows={3} {...reg} {...aria} />
          : f.upload === "photo" ? <Photo id={id} value={(at(v, f.name) as string) || null} set={(x) => form.setValue(f.name, x, { shouldDirty: true })} />
          : f.type === "file" ? <Upload id={id} kind={f.upload!} value={f.name.endsWith("Key") ? "key" : "id"} onDone={(x) => form.setValue(f.name, x, { shouldDirty: true, shouldValidate: !!err })} />
            : f.type === "money" ? <div className="relative"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-3">Rs</span><Input inputMode="decimal" className="tabular pl-9" {...reg} {...aria} /></div>
              : f.type === "percent" ? <div className="relative"><Input inputMode="decimal" className="tabular pr-8" {...reg} {...aria} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-3">%</span></div>
              : f.type === "password" ? <Secret autoComplete={f.autoComplete ?? "new-password"} {...reg} {...aria} />
                : <Input type={f.type ?? "text"} autoComplete={f.autoComplete ?? "off"} {...reg} {...aria} />}{note}</div>;
  })}</div>;
}
export type FormProps = { schema: z.ZodType; fields: FieldDef[]; defaults: Values; action: (v: never) => Promise<Result<unknown>>; submit: string; busyLabel?: string; done?: string; onDone?: (data: unknown) => void; wrap?: (v: unknown) => unknown; href?: string; children?: (form: UseFormReturn<FieldValues>) => React.ReactNode };
export function SchemaForm({ schema, fields, defaults, action, submit, busyLabel = "Saving…", done, onDone, wrap, href, children }: FormProps) {
  const form = useForm<FieldValues>({ resolver: zodResolver(schema as never) as never, defaultValues: defaults }), [error, setError] = useState(""), [busy, start] = useTransition(), router = useRouter(), idp = useId();
  const send = form.handleSubmit((values) => start(async () => {
    setError(""); const r = await action((wrap ? wrap(values) : values) as never);
    if (!r.ok) { setError(r.error); for (const [k, m] of Object.entries(r.fields ?? {})) form.setError(k.replace(/^data\./, ""), { message: m }); return; }
    if (done) toast(done); onDone?.(r.data); if (href) router.push(href.replace(":id", String((r.data as { id?: string })?.id ?? r.data)));
  }), (e) => { const list = Object.keys(e); if (!fields.some((f) => at(e, f.name))) setError(`Check ${list.join(", ")}`); });
  return <form onSubmit={send} noValidate className="space-y-5">{error && <div role="alert"><Banner status="error" title={error} /></div>}<Fields form={form} fields={fields} idp={idp} />{children?.(form)}<Button type="submit" disabled={busy} className="min-w-32">{busy ? busyLabel : submit}</Button></form>;
}
export function Modal({ trigger, title, text, children, wide, open, onOpenChange }: { trigger?: React.ReactNode; title: string; text?: string; children: React.ReactNode; wide?: boolean; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>{trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}<DialogContent className={cn("max-h-[90dvh] overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-lg")} {...(text ? {} : { "aria-describedby": undefined })}><DialogHeader><DialogTitle className="text-[19px] font-medium">{title}</DialogTitle>{text && <DialogDescription>{text}</DialogDescription>}</DialogHeader>{children}</DialogContent></Dialog>;
}
/** One click, or a reason first when the action is one that has to be explained. */
export function ActionButton({ action, input, label, title, text, reason, done, variant = "outline", size = "default", icon, confirm }: { action: (v: never) => Promise<Result<unknown>>; input: Values; label: string; title?: string; text?: string; reason?: boolean | "optional"; done?: string; variant?: React.ComponentProps<typeof Button>["variant"]; size?: React.ComponentProps<typeof Button>["size"]; icon?: React.ReactNode; confirm?: boolean }) {
  const [open, setOpen] = useState(false), [why, setWhy] = useState(""), [error, setError] = useState(""), [busy, start] = useTransition(), id = useId();
  const go = () => start(async () => { setError(""); const r = await action({ ...input, ...(reason ? { reason: why } : {}) } as never); if (!r.ok) { if (reason || confirm) setError(r.error); else toast.error(r.error); } else { setOpen(false); setWhy(""); if (done) toast(done); } });
  if (!reason && !confirm) return <Button variant={variant} size={size} disabled={busy} onClick={go}>{icon}{busy ? "Working…" : label}</Button>;
  return <Modal open={open} onOpenChange={setOpen} title={title ?? label} text={text} trigger={<Button variant={variant} size={size}>{icon}{label}</Button>}>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); go(); }}>{error && <div role="alert"><Banner status="error" title={error} /></div>}{reason && <div><Label htmlFor={id} optional={reason === "optional"}>Reason</Label><Textarea id={id} rows={3} value={why} onChange={(e) => setWhy(e.target.value)} required={reason === true} minLength={reason === true ? 3 : undefined} /></div>}<Button type="submit" variant={variant === "outline" || variant === "ghost" ? "default" : variant} disabled={busy}>{busy ? "Working…" : label}</Button></form>
  </Modal>;
}
