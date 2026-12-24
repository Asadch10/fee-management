"use client";
import { useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, type Option } from "./form";
export type Filter = { name: string; label: string; type: "search" | "select" | "month" | "date" | "money"; options?: Option[]; empty?: string; keep?: boolean; hint?: string };
/** Filters live in the URL, so a filtered list can be shared, reloaded and exported as seen. */
export function Filters({ items, values }: { items: Filter[]; values: Record<string, string | undefined> }) {
  const ref = useRef<HTMLFormElement>(null), router = useRouter(), path = usePathname(), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = () => { const q = new URLSearchParams(); for (const [k, v] of new FormData(ref.current!)) if (v) q.set(k, String(v)); if (values.tab) q.set("tab", values.tab); router.replace(`${path}?${q}`, { scroll: false }); };
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(go, 350); }, dirty = items.some((i) => values[i.name] && !(i.type === "month" && i.keep));
  const name = "mb-1 block text-[13px] text-ink-3";
  return <form ref={ref} onSubmit={(e) => { e.preventDefault(); go(); }} className="mb-4 grid grid-cols-2 items-end gap-3 rounded-lg border bg-sheet p-4 sm:flex sm:flex-wrap" role="search">
    {items.map((i) => i.type === "search" ? <label key={i.name} className="col-span-2 min-w-64 flex-1"><span className={name}>{i.label}</span><span className="relative block"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-ink-3" strokeWidth={1.5} /><Input name={i.name} placeholder={i.hint} defaultValue={values[i.name]} onChange={later} className="pl-9" /></span></label>
      : <label key={i.name} className="min-w-0 sm:w-40"><span className={name}>{i.label}</span>{i.type === "select" ? <Select name={i.name} options={i.options ?? []} empty={i.empty ?? "Any"} defaultValue={values[i.name] ?? ""} onChange={go} />
        : <Input name={i.name} type={i.type === "money" ? "text" : i.type} inputMode={i.type === "money" ? "decimal" : undefined} placeholder={i.hint} defaultValue={values[i.name]} onChange={i.type === "money" ? later : go} className="px-2.5 text-sm" />}</label>)}
    {dirty && <Button type="button" variant="ghost" className="justify-self-start" onClick={() => { ref.current?.reset(); router.replace(path + (values.tab ? `?tab=${values.tab}` : "")); }}>Clear</Button>}
  </form>;
}
