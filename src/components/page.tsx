import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { formatAmount } from "@/lib/money";
import type { ChallanStatus } from "@/lib/fees";
import { cn } from "@/lib/utils";

export function Page({ title, back, actions, children, narrow }: { title: React.ReactNode; back?: { href: string; label: string }; actions?: React.ReactNode; children: React.ReactNode; narrow?: boolean }) {
  return (
    <div className={cn("mx-auto w-full px-4 pb-20 pt-6 sm:px-8", narrow ? "max-w-[960px]" : "max-w-[1440px]")}>
      {back && <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-[13px] text-ink-3 hover:text-ink"><ChevronLeft className="size-4" strokeWidth={1.5} />{back.label}</Link>}
      <header className="mb-6 flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3"><h1 className="text-[26px] leading-tight tracking-[-0.01em]">{title}</h1>{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}</header>
      {children}
    </div>
  );
}
export function Section({ title, hint, actions, children, className }: { title?: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mb-10", className)}>
      {(title || actions) && <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div>{title && <h2 className="text-[17px] leading-6">{title}</h2>}{hint && <p className="mt-1 max-w-[68ch] text-sm text-ink-3">{hint}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>}
      {children}
    </section>
  );
}
export const Sheet = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("rounded-lg border bg-sheet", className)}>{children}</div>;
/** Rs is quiet, the figure is not. */
export function Money({ paisa, className, sign }: { paisa: number; className?: string; sign?: boolean }) {
  return <span className={cn("tabular whitespace-nowrap", className)}><span className="mr-1 text-[0.82em] text-ink-3">{sign && paisa > 0 ? "+ " : ""}{paisa < 0 ? "− " : ""}Rs</span>{formatAmount(Math.abs(paisa))}</span>;
}
export function Figures({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return <dl className="mb-4 grid grid-cols-2 gap-px [&:has(+section)]:mb-8 overflow-hidden rounded-lg border bg-rule lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ "--n": Math.min(items.length, 5) } as React.CSSProperties}>{items.map((i) => <div key={i.label} className="bg-sheet px-5 py-4 max-lg:last:odd:col-span-2"><dt className="text-[13px] text-ink-3">{i.label}</dt><dd className="mt-1 text-[22px] leading-7">{i.value}</dd>{i.note && <dd className="mt-1 text-[13px] text-ink-3">{i.note}</dd>}</div>)}</dl>;
}
const TONE: Record<string, string> = {
  PAID: "bg-green-wash text-green-deep", POSTED: "bg-green-wash text-green-deep", active: "bg-green-wash text-green-deep", OVERDUE: "bg-red-wash text-red", REVERSED: "bg-red-wash text-red", REJECTED: "bg-red-wash text-red", suspended: "bg-red-wash text-red",
  PARTIAL: "bg-amber-wash text-amber", PENDING: "bg-amber-wash text-amber", on_leave: "bg-amber-wash text-amber", VOID: "bg-well text-ink-3 line-through",
};
const WORD: Record<string, string> = { DRAFT: "Draft", UNPAID: "Unpaid", PARTIAL: "Partial", PAID: "Paid", OVERDUE: "Overdue", VOID: "Void", PENDING: "Needs approval", POSTED: "Received", REJECTED: "Rejected", REVERSED: "Reversed", active: "Active", inactive: "Inactive", graduated: "Graduated", closed: "Closed", upcoming: "Upcoming", suspended: "Suspended", on_leave: "On leave", left: "Left" };
export const Status = ({ value }: { value: ChallanStatus | (string & {}) }) => <span className={cn("inline-flex h-6 items-center rounded-sm px-2 text-[13px]", TONE[value] ?? "bg-well text-ink-2")}>{WORD[value] ?? value}</span>;
export function Details({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return <dl className={cn("grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3", className)}>{items.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[13px] text-ink-3">{k}</dt><dd className="mt-0.5 break-words">{v || <span className="text-ink-3">Not given</span>}</dd></div>)}</dl>;
}
export function TabLinks({ base, tabs, current }: { base: string; tabs: [string, string][]; current: string }) {
  return <nav aria-label="Sections" className="mb-6 flex gap-6 overflow-x-auto border-b">{tabs.map(([k, l]) => <Link key={k} href={`${base}${base.includes("?") ? "&" : "?"}tab=${k}`} scroll={false} aria-current={k === current ? "page" : undefined} className={cn("-mb-px whitespace-nowrap border-b-2 py-2.5 text-sm", k === current ? "border-green text-ink" : "border-transparent text-ink-3 hover:text-ink")}>{l}</Link>)}</nav>;
}
export function Avatar({ name, photoKey, size = 36 }: { name: string; photoKey?: string | null; size?: number }) {
  const s = { width: size, height: size };
  return photoKey ? <img src={`/api/files/${photoKey}`} alt="" style={s} className="shrink-0 rounded-md object-cover" /> : <span aria-hidden style={{ ...s, fontSize: size * 0.36 }} className="inline-flex shrink-0 items-center justify-center rounded-md bg-well text-ink-2">{name.split(/\s+/).slice(0, 2).map((x) => x[0]).join("")}</span>;
}
/** Where a total comes from, as short bars that share one scale. */
export function Breakdown({ rows }: { rows: { name: string; note?: React.ReactNode; paisa: number }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.paisa));
  return <Sheet className="grid gap-x-10 gap-y-4 p-5 md:grid-cols-2">{rows.map((r) => <div key={r.name} className="text-sm"><div className="flex justify-between gap-4"><span>{r.name}{r.note !== undefined && <span className="ml-2 text-ink-3">{r.note}</span>}</span><Money paisa={r.paisa} /></div><div aria-hidden className="mt-2 h-1.5 rounded-sm bg-well"><div className="h-full rounded-sm bg-green" style={{ width: `${Math.max(0, (r.paisa / top) * 100)}%` }} /></div></div>)}</Sheet>;
}
