"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth, formatMonthShort } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
export type TrendRow = { month: string; billed: number; received: number };
const short = (p: number) => { const r = p / 100; return r >= 1e7 ? `${+(r / 1e7).toFixed(1)} cr` : r >= 1e5 ? `${+(r / 1e5).toFixed(1)} lac` : r >= 1000 ? `${Math.round(r / 1000)}k` : String(r); };
const Key = ({ c, children }: { c: string; children: React.ReactNode }) => <span className="inline-flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: c }} />{children}</span>;
/** Billed is the quiet reference, money received is the bar that matters. */
export function Trend({ rows }: { rows: TrendRow[] }) {
  const first = rows.findIndex((r) => r.billed || r.received), shown = rows.slice(first < 0 ? 0 : Math.min(first, 3)); // months before the school started say nothing
  return (
    <figure>
      <figcaption className="mb-4 flex gap-5 text-[13px] text-ink-2"><Key c="var(--bar-billed)">Billed</Key><Key c="var(--green)">Received</Key></figcaption>
      <div className="h-64" aria-hidden><ResponsiveContainer width="100%" height="100%"><BarChart data={shown} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--rule)" /><XAxis dataKey="month" tickFormatter={formatMonthShort} tickLine={false} axisLine={{ stroke: "var(--rule-strong)" }} tick={{ fill: "var(--ink-3)", fontSize: 13 }} /><YAxis tickFormatter={short} width={56} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 13 }} />
        <Tooltip cursor={{ fill: "var(--well)" }} content={({ active, payload }) => { const r = payload?.[0]?.payload as TrendRow | undefined; return active && r ? <div className="tabular rounded-md border bg-sheet px-3 py-2 text-[13px] shadow-float"><p className="mb-1">{formatMonth(r.month)}</p><p className="text-ink-2"><Key c="var(--bar-billed)">Billed {formatMoney(r.billed)}</Key></p><p className="text-ink-2"><Key c="var(--green)">Received {formatMoney(r.received)}</Key></p></div> : null; }} />
        <Bar dataKey="billed" fill="var(--bar-billed)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} /><Bar dataKey="received" fill="var(--green)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
      </BarChart></ResponsiveContainer></div>
      <details className="mt-3 text-[13px]"><summary className="w-fit text-ink-3 hover:text-ink">Show as a table</summary><table className="mt-2 w-full max-w-md"><thead className="text-left text-ink-3"><tr><th className="py-1 font-normal">Month</th><th className="text-right font-normal">Billed</th><th className="text-right font-normal">Received</th></tr></thead><tbody>{shown.map((r) => <tr key={r.month} className="border-t"><td className="py-1.5">{formatMonth(r.month)}</td><td className="text-right">{formatMoney(r.billed)}</td><td className="text-right">{formatMoney(r.received)}</td></tr>)}</tbody></table></details>
    </figure>
  );
}
