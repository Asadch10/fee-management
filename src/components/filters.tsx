"use client";
import { useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, type Option } from "./form";
export type Filter = { name: string; label: string; type: "search" | "select" | "month" | "date" | "money"; options?: Option[]; empty?: string; keep?: boolean };
/** Filters live in the URL, so a filtered list can be shared, reloaded and exported as seen. */
export function Filters({ items, values }: { items: Filter[]; values: Record<string, string | undefined> }) {
  const ref = useRef<HTMLFormElement>(null), router = useRouter(), path = usePathname(), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = () => { const q = new URLSearchParams(); for (const [k, v] of new FormData(ref.current!)) if (v) q.set(k, String(v)); if (values.tab) q.set("tab", values.tab); router.replace(`${path}?${q}`, { scroll: false }); };
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(go, 350); }, dirty = items.some((i) => values[i.name] && !(i.type === "month" && i.keep));
  return <form ref={ref} onSubmit={(e) => { e.preventDefault(); go(); }} className="mb-4 flex flex-wrap items-end gap-2" role="search">
    {items.map((i) => i.type === "search" ? <div key={i.name} className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-ink-3" strokeWidth={1.5} /><Input name={i.name} aria-label={i.label} placeholder={i.label} defaultValue={values[i.name]} onChange={later} className="bg-sheet pl-9" /></div>
      : i.type === "select" ? <Select key={i.name} name={i.name} aria-label={i.label} options={i.options ?? []} empty={i.empty ?? i.label} defaultValue={values[i.name] ?? ""} onChange={go} className="bg-sheet" />
        : <label key={i.name} className="flex items-center gap-2 text-[13px] text-ink-3">{i.label}<Input name={i.name} type={i.type === "money" ? "text" : i.type} inputMode={i.type === "money" ? "decimal" : undefined} defaultValue={values[i.name]} onChange={i.type === "money" ? later : go} className={`bg-sheet text-ink ${i.type === "money" ? "w-24" : "w-40"}`} /></label>)}
    {dirty && <Button type="button" variant="ghost" onClick={() => { ref.current?.reset(); router.replace(path + (values.tab ? `?tab=${values.tab}` : "")); }}>Clear</Button>}
  </form>;
}
