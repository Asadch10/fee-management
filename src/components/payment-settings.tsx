"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { QrCode } from "lucide-react";
import { toast } from "sonner";
import { saveListItem } from "@/app/actions";
import { Switch } from "@/components/ui/switch";
import { FormDialog } from "./forms";
import type { Option } from "./form";
import { Move } from "./settings-forms";
export type Method = { name: string; accountId: string; requiresReference: boolean; requiresProof: boolean; active: boolean; accountTitle: string; accountNumber: string; showOnChallan: boolean; qrKey: string | null; showQr: boolean };
/** One payment method: what the office needs to record it, and what parents see on the challan. */
export function MethodCard({ id, m, accounts, first, last }: { id: string; m: Method; accounts: Option[]; first: boolean; last: boolean }) {
  const [busy, start] = useTransition(), router = useRouter(), set = (p: Partial<Method>) => start(async () => { const r = await saveListItem({ kind: "method", id, data: { ...m, ...p } } as never); if (r.ok) { toast("Saved"); router.refresh(); } else toast.error(Object.values(r.fields ?? {})[0] ?? r.error); });
  const rules = [`Goes into ${accounts.find((a) => a.value === m.accountId)?.label ?? "an archived account"}`, m.requiresReference && "needs a reference", m.requiresProof && "needs proof"].filter(Boolean).join(", ");
  // Cash needs neither, so it is not asked for them; Edit still offers both.
  const hasNo = !!m.accountNumber || m.showOnChallan, hasQr = !!m.qrKey || m.showQr, online = m.requiresReference || m.requiresProof || hasNo || hasQr, missing = !online ? "" : !hasNo && !hasQr ? "Add QR code or number" : !hasQr ? "Add QR code" : !hasNo ? "Add account number" : "";
  return <li className={`px-5 py-4 ${m.active ? "" : "text-ink-3"}`}><div className="flex items-start gap-4">
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-paper">{m.qrKey ? <img src={`/api/files/${m.qrKey}`} alt={`QR code for ${m.name}`} className="size-full" /> : <QrCode aria-hidden className="size-6 text-rule-strong" strokeWidth={1.25} />}</div>
    <div className="min-w-0 flex-1"><p className="font-medium">{m.name}{!m.active && <span className="ml-2 text-[13px] font-normal">Archived</span>}</p>{(m.accountNumber || m.accountTitle) && <p className="break-words text-sm text-ink-2">{[m.accountTitle, m.accountNumber].filter(Boolean).join(", ")}</p>}<p className="text-[13px] text-ink-3">{rules}</p></div>
    <div className="flex items-center gap-1"><Move kind="method" id={id} first={first} last={last} /><FormDialog form="method" id={id} label="Edit" title={`Edit ${m.name}`} size="sm" variant="ghost" options={{ accounts }} defaults={m} /></div></div>
    {m.active && (hasNo || hasQr || missing) && <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-2 pl-[72px] text-sm">
      {hasNo && <label className="flex items-center gap-2.5"><Switch aria-label={`Account number of ${m.name} on challans`} checked={m.showOnChallan} disabled={busy} onCheckedChange={(v) => set({ showOnChallan: v })} />Number on challan</label>}
      {hasQr && <label className="flex items-center gap-2.5"><Switch aria-label={`QR code of ${m.name} on challans`} checked={m.showQr} disabled={busy} onCheckedChange={(v) => set({ showQr: v })} />QR code on challan</label>}
      {missing && <FormDialog form="method" id={id} label={missing} title={`Edit ${m.name}`} size="sm" options={{ accounts }} defaults={m} />}</div>}
  </li>;
}
