import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { dismissChecklist } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Customise } from "@/components/customise";
import { ActionButton } from "@/components/form";
import { Money, Page, Section, Sheet } from "@/components/page";
import { Trend } from "@/components/trend";
import { actionLabel } from "@/lib/activity";
import { formatInstant, formatMonth } from "@/lib/dates";
import { DASHBOARD_ACTIONS, DASHBOARD_CARDS } from "@/lib/settings";
import { can } from "@/server/context";
import type { Permission } from "@/lib/permissions";
import { pageCtx } from "@/server/request";
import { dashboard } from "@/server/services/reports";
export const metadata: Metadata = { title: "Dashboard" };
export default async function Dashboard() {
  const c = await pageCtx("students.view"), d = await dashboard(c), st = d.st, cfg = c.settings.dashboard, month = formatMonth(d.month);
  const money = (paisa: number | undefined) => (paisa === undefined ? null : <Money paisa={paisa} />);
  const values: Record<string, { v: React.ReactNode; note?: string; href?: string } | null> = {
    collected: st && { v: money(st.receivedPaisa), note: month, href: "/payments" }, billed: st && { v: money(st.billedPaisa), note: month, href: "/challans" }, outstanding: st && { v: money(st.outstandingPaisa), note: "All months", href: "/recovery" }, partial: st && { v: money(st.partialPaisa), note: `${st.partialCount} part-paid ${st.partialCount === 1 ? "challan" : "challans"}` },
    students: { v: d.students, href: "/students" }, classes: { v: d.classes }, staff: can(c, "staff.view") ? { v: d.staff, href: "/staff" } : null, salariesPaid: st && { v: money(st.salariesPaidPaisa), note: month }, salariesPending: st && { v: money(st.salariesPendingPaisa), note: "Up to this month" },
    expenses: st && { v: money(st.expensesPaisa), note: month, href: "/expenses" }, cash: st && { v: money(d.cashPaisa) }, bank: st && { v: money(d.bankPaisa) }, net: st && { v: money(st.netPaisa), note: month },
  };
  const cards = cfg.cards.flatMap((k) => (values[k] ? [{ key: k, label: DASHBOARD_CARDS[k], ...values[k]! }] : [])), lead = cards.slice(0, 3), rest = cards.slice(3), actions = cfg.actions.map((k) => DASHBOARD_ACTIONS[k]).filter((a) => a && can(c, a.permission as Permission));
  const steps = d.checklist && ([["logo", "Add the school logo", "It prints on every challan and receipt", "/settings?tab=school"], ["components", "Check the fee components", "Rename them to match your own fee sheet", "/settings?tab=fees"], ["layout", "Set the challan layout", "Bank details, copies and colours", "/templates"], ["class", "Create the first class", "With its sections and fee package", "/settings?tab=classes"], ["student", "Admit the first student", "Then you can generate challans", "/students/new"]] as const), left = steps?.filter(([k]) => !d.checklist![k]).length;
  return (
    <Page wide title={month} actions={<>{can(c, "settings.manage") && <Customise cards={cfg.cards} actions={cfg.actions} />}{actions.map((a, i) => <Button key={a.href} asChild variant={i ? "outline" : "default"}><Link href={a.href}>{a.label}</Link></Button>)}</>}>
      {steps && <Section title={left ? "Finish setting up" : "Setup is complete"} hint={left ? `${5 - left} of 5 done. You can do these in any order.` : undefined} actions={<ActionButton action={dismissChecklist} input={{}} label={left ? "Skip for now" : "Hide this"} variant="ghost" />}><Sheet><ol className="divide-y">{steps.map(([k, t, why, href]) => <li key={k}><Link href={href} className="flex min-h-14 items-center gap-4 px-5 py-2 hover:bg-well"><span className={`flex size-5 shrink-0 items-center justify-center rounded-sm border ${d.checklist![k] ? "border-green bg-green text-paper" : "border-rule-strong"}`}>{d.checklist![k] && <Check className="size-3.5" strokeWidth={2} />}</span><span className={d.checklist![k] ? "text-ink-3" : ""}>{t}<span className="block text-[13px] text-ink-3">{d.checklist![k] ? "Done" : why}</span></span></Link></li>)}</ol></Sheet></Section>}
      {d.pending > 0 && <Link href="/payments" className="mb-6 flex items-center justify-between rounded-lg bg-amber-wash px-5 py-3 text-sm text-amber hover:underline underline-offset-3">{d.pending} {d.pending === 1 ? "payment is" : "payments are"} waiting for approval</Link>}
      {cards.length > 0 && <div className="mb-10 rounded-lg border bg-sheet"><dl className="grid sm:grid-cols-3">{lead.map((x, i) => <div key={x.key} className={`px-6 py-5 ${i ? "border-t sm:border-l sm:border-t-0" : ""}`}><dt className="text-sm text-ink-3">{x.href ? <Link className="hover:text-ink hover:underline underline-offset-3" href={x.href}>{x.label}</Link> : x.label}</dt><dd className="mt-1 text-[30px] leading-9 tracking-[-0.01em]">{x.v}</dd>{x.note && <dd className="mt-1 text-[13px] text-ink-3">{x.note}</dd>}</div>)}</dl>
        {rest.length > 0 && <><div className="perforation mx-6" aria-hidden /><dl className="grid gap-x-10 px-6 py-3 sm:grid-cols-2 xl:grid-cols-3">{rest.map((x) => <div key={x.key} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-sm text-ink-3">{x.href ? <Link className="hover:text-ink hover:underline underline-offset-3" href={x.href}>{x.label}</Link> : x.label}{x.note && x.note !== month && <span className="ml-2 text-[13px]">({x.note.toLowerCase()})</span>}</dt><dd>{x.v}</dd></div>)}</dl></>}</div>}
      <div className={d.trend && d.recent.length ? "grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}>
        {d.trend && <Section title="Billed and received, last six months"><Sheet className="p-5"><Trend rows={d.trend} /></Sheet></Section>}
        {d.recent.length > 0 && <Section title="Recent activity" actions={<Link className="link text-sm" href="/audit">See all</Link>}><Sheet className="divide-y">{d.recent.map((a) => <p key={a.id} className="px-5 py-3 text-sm">{a.label}<span className="block text-[13px] text-ink-3">{actionLabel(a.action)}, {a.userName}, {formatInstant(a.createdAt, c.school.timezone)}</span></p>)}</Sheet></Section>}
      </div>
      {c.role.key === "teacher" && <Button asChild variant="outline"><Link href="/students">Open my class</Link></Button>}
    </Page>
  );
}
