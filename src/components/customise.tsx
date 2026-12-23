"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { resetSettings, saveDashboard } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DASHBOARD_ACTIONS, DASHBOARD_CARDS } from "@/lib/settings";
import { Modal } from "./form";
type Pick = { key: string; on: boolean };
const init = (all: string[], on: string[]): Pick[] => [...on.filter((k) => all.includes(k)).map((key) => ({ key, on: true })), ...all.filter((k) => !on.includes(k)).map((key) => ({ key, on: false }))];
function Order({ title, items, label, set }: { title: string; items: Pick[]; label: (k: string) => string; set: (p: Pick[]) => void }) {
  const move = (i: number, d: number) => { const n = [...items]; [n[i], n[i + d]] = [n[i + d], n[i]]; set(n); };
  return <fieldset><legend className="mb-2 text-sm text-ink-2">{title}</legend><ul className="divide-y rounded-md border">{items.map((x, i) => <li key={x.key} className="flex h-10 items-center gap-1 pl-3 pr-1 text-sm"><label className="flex flex-1 items-center gap-3"><Checkbox checked={x.on} onCheckedChange={(v) => set(items.map((y) => (y.key === x.key ? { ...y, on: !!v } : y)))} />{label(x.key)}</label><Button type="button" size="icon-sm" variant="ghost" aria-label={`Move ${label(x.key)} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp strokeWidth={1.5} /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Move ${label(x.key)} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown strokeWidth={1.5} /></Button></li>)}</ul></fieldset>;
}
export function Customise({ cards, actions }: { cards: string[]; actions: string[] }) {
  const [open, setOpen] = useState(false), [a, setA] = useState(() => init(Object.keys(DASHBOARD_CARDS), cards)), [b, setB] = useState(() => init(Object.keys(DASHBOARD_ACTIONS), actions)), [busy, start] = useTransition(), on = (p: Pick[]) => p.filter((x) => x.on).map((x) => x.key);
  const go = (f: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await f(); if (r.ok) { setOpen(false); toast("Dashboard updated"); } else toast.error(r.error); });
  return <Modal open={open} onOpenChange={(o) => { setOpen(o); if (o) { setA(init(Object.keys(DASHBOARD_CARDS), cards)); setB(init(Object.keys(DASHBOARD_ACTIONS), actions)); } }} title="Customise the dashboard" text="Choose what appears and in what order. This applies to everyone in the school who may see the figures." trigger={<Button variant="ghost"><SlidersHorizontal strokeWidth={1.5} />Customise</Button>}><div className="space-y-5"><Order title="Figures" items={a} set={setA} label={(k) => DASHBOARD_CARDS[k]} /><Order title="Quick actions" items={b} set={setB} label={(k) => DASHBOARD_ACTIONS[k].label} /><div className="flex gap-2"><Button disabled={busy} onClick={() => go(() => saveDashboard({ cards: on(a), actions: on(b) }))}>Save</Button><Button variant="ghost" disabled={busy} onClick={() => go(() => resetSettings({ key: "dashboard" }))}>Restore defaults</Button></div></div></Modal>;
}
