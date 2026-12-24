"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { toast } from "sonner";
import { saveWaysToPay } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { TemplateConfig } from "@/lib/docs/config";
import { onlinePayment, type SchoolBlock } from "@/lib/docs/data";
import { sampleChallan } from "@/lib/docs/sample";
import { CopyPreview } from "./copy-preview";
import { Section, Sheet } from "./page";
import { QrUpload } from "./qr-upload";
type Saved = { online: boolean; qrKey: string | null; show: boolean; whatsapp: string };
/** Cash, or cash and one QR code. The challan beside it follows every change before it is saved. */
export function WaysToPay({ saved, school, config, templateId }: { saved: Saved; school: SchoolBlock; config: TemplateConfig | null; templateId: string }) {
  const [v, setV] = useState(saved), [errors, setErrors] = useState<Record<string, string>>({}), [busy, start] = useTransition(), router = useRouter();
  const set = (p: Partial<Saved>) => { setV((x) => ({ ...x, ...p })); setErrors({}); }, dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const save = () => start(async () => { const r = await saveWaysToPay(v); if (r.ok) { toast("Saved"); router.refresh(); } else { setErrors(r.fields ?? {}); if (!r.fields || !Object.keys(r.fields).length) toast.error(r.error); } });
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 xl:grid-cols-[minmax(0,1fr)_300px]">
    <Section title="How can parents pay?"><Sheet className="flex flex-col items-start gap-6 p-6">
      <SegmentedControl label="How can parents pay?" value={v.online ? "online" : "cash"} onChange={(x) => set({ online: x === "online" })}><SegmentedControlItem value="cash" label="Cash only" /><SegmentedControlItem value="online" label="Cash and online" /></SegmentedControl>
      {v.online && <>
        <div><Label htmlFor="qr" className="mb-2">QR code from your banking app</Label><QrUpload id="qr" value={v.qrKey} onDone={(qrKey) => set({ qrKey, show: !!qrKey })} />{errors.qrKey && <p role="alert" className="mt-1 text-[13px] text-red">{errors.qrKey}</p>}</div>
        <div className="w-full max-w-64"><Label htmlFor="wa" className="mb-2">WhatsApp number for receipts</Label><Input id="wa" type="tel" value={v.whatsapp} aria-invalid={!!errors.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} />{errors.whatsapp && <p role="alert" className="mt-1 text-[13px] text-red">{errors.whatsapp}</p>}</div>
        <div><label className="flex w-fit items-center gap-3 text-sm"><Switch checked={v.show} disabled={!v.qrKey} onCheckedChange={(show) => set({ show })} />Show on challan</label>{!v.qrKey && <p className="mt-1.5 text-[13px] text-ink-3">Upload the QR code first</p>}</div>
      </>}
      <Button disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : "Save"}</Button>
    </Sheet></Section>
    <Section title="On the challan" hint={config ? "After you save, every challan prints like this, issued ones too" : "Pre-printed forms do not print the QR code"}>{config && <CopyPreview config={config} snapshot={{ ...sampleChallan(school), payment: v.online && v.show && v.qrKey ? onlinePayment(v.qrKey, v.whatsapp.trim()) : undefined }} className="shadow-lift" />}<Link className="link mt-3 inline-block text-sm" href={`/templates/${templateId}`}>Change the design</Link></Section>
  </div>;
}
