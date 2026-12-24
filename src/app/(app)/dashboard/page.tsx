import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { dismissChecklist, prepareSalaries } from "@/app/actions";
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
    collected: st && { v: money(st.receivedPaisa), note: month, href: "/payments" }, billed: st && { v: money(st.billedPaisa), note: month, href: "/challans" }, outstanding: st && { v: money(st.outstandingPaisa), note: "Unpaid fees, all months", href: "/recovery" }, partial: st && { v: money(st.partialPaisa), note: `${st.partialCount} part-paid ${st.partialCount === 1 ? "challan" : "challans"}` },
    students: { v: d.students, href: "/students" }, classes: { v: d.classes }, staff: can(c, "staff.view") ? { v: d.staff, href: "/staff" } : null, salariesPaid: st && { v: money(st.salariesPaidPaisa), note: month, href: "/staff?tab=salaries" }, salariesPending: st && { v: money(st.salariesPendingPaisa), note: "Up to this month", href: "/staff?tab=salaries" },
    expenses: st && { v: money(st.expensesPaisa), note: month, href: "/expenses" }, cash: st && { v: money(d.cashPaisa), href: "/cashbook" }, bank: st && { v: money(d.bankPaisa), href: "/cashbook" }, net: st && { v: money(st.netPaisa), note: month, href: "/statement" },
  };
  const cards = cfg.cards.flatMap((k) => (values[k] ? [{ key: k, label: DASHBOARD_CARDS[k], ...values[k]! }] : [])), lead = cards.slice(0, 4), rest = cards.slice(4), actions = cfg.actions.map((k) => DASHBOARD_ACTIONS[k]).filter((a) => a && can(c, a.permission as Permission));
  const steps = d.checklist && ([["logo", "Add the school logo", "It prints on every challan and receipt", "/settings?tab=school"], ["components", "Check the fee components", "Rename them to match your own fee sheet", "/settings?tab=fees"], ["layout", "Set the challan layout", "Bank details, copies and colours", "/templates"], ["class", "Create the first class", "With its sections and fee package", "/settings?tab=classes"], ["student", "Admit the first student", "Then you can generate challans", "/students/new"]] as const), left = steps?.filter(([k]) => !d.checklist![k]).length;
  const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`, w = d.todo, go = (href: string, label: string) => <Button asChild size="sm" variant="outline"><Link href={href}>{label}</Link></Button>;
  const todo = [
    w.pending > 0 && { k: "pending", text: `${many(w.pending, "payment waits", "payments wait")} for approval`, act: go("/payments", "Review") },
    w.unbilled > 0 && { k: "unbilled", text: `${many(w.unbilled, "student has", "students have")} no challan for ${month}`, act: go(`/challans/generate?month=${d.month}`, "Generate") },
    w.drafts > 0 && { k: "drafts", text: `${many(w.drafts, "draft challan", "draft challans")} to check and issue`, act: go(`/challans?month=${d.month}&status=DRAFT`, "Open") },
    w.slips > 0 && { k: "slips", text: `${many(w.slips, "salary slip", "salary slips")} for ${month} not generated`, act: <ActionButton action={prepareSalaries} input={{ month: d.month }} size="sm" label="Generate" done={`Salary slips for ${month} are ready`} /> },
    w.overdue > 0 && { k: "overdue", text: `${many(w.overdue, "challan is", "challans are")} past the due date`, act: go("/recovery?status=OVERDUE", "Follow up") },
  ].filter((x) => !!x), works = (["payments.approve", "challans.manage", "staff.manage"] as Permission[]).some((p) => can(c, p));
  const name = (x: { label: string; href?: string }) => (x.href ? <Link className="hover:text-ink hover:underline underline-offset-3" href={x.href}>{x.label}</Link> : x.label), pair = "grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]", panel = "min-w-0 rounded-lg border bg-sheet";
  const Head = ({ title, action }: { title: string; action?: React.ReactNode }) => <div className="flex h-14 items-center justify-between gap-4 border-b px-5"><h2 className="text-[15px]">{title}</h2>{action}</div>;
  return (
    <Page title={<>Dashboard <span className="text-ink-3">{month}</span></>} actions={<>{can(c, "settings.manage") && <Customise cards={cfg.cards} actions={cfg.actions} />}{actions.map((a, i) => <Button key={a.href} asChild variant={i ? "outline" : "default"}><Link href={a.href}>{a.label}</Link></Button>)}</>}>
      {steps && <Section className="mb-6" title={left ? "Finish setting up" : "Setup is complete"} hint={left ? `${5 - left} of 5 done. You can do these in any order.` : undefined} actions={<ActionButton action={dismissChecklist} input={{}} label={left ? "Skip for now" : "Hide this"} variant="ghost" />}><Sheet><ol className="divide-y">{steps.map(([k, t, why, href]) => <li key={k}><Link href={href} className="flex min-h-14 items-center gap-4 px-5 py-2 hover:bg-well"><span className={`flex size-5 shrink-0 items-center justify-center rounded-sm border ${d.checklist![k] ? "border-green bg-green text-paper" : "border-rule-strong"}`}>{d.checklist![k] && <Check className="size-3.5" strokeWidth={2} />}</span><span className={d.checklist![k] ? "text-ink-3" : ""}>{t}<span className="block text-[13px] text-ink-3">{d.checklist![k] ? "Done" : why}</span></span></Link></li>)}</ol></Sheet></Section>}
      <div className="space-y-4">
        {lead.length > 0 && <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">{lead.map((x) => <div key={x.key} className={`${panel} p-4 sm:p-5`}><dt className="text-sm text-ink-2">{name(x)}</dt><dd className="mt-2 text-[22px] leading-8 tracking-[-0.01em] sm:text-[28px] sm:leading-9">{x.v}</dd><dd className="mt-1 text-[13px] text-ink-3">{x.note ?? "Now"}</dd></div>)}</dl>}
        <div className={d.trend && works ? pair : "space-y-4"}>
          {d.trend && <section className={panel}><Head title="Fees billed and received" /><div className="p-5"><Trend rows={d.trend} /></div></section>}
          {works && <section className={panel}><Head title="To do" />{todo.length ? <ul className="divide-y">{todo.map((x) => <li key={x.k} className="flex min-h-14 items-center justify-between gap-4 px-5 py-3 text-sm"><span>{x.text}</span>{x.act}</li>)}</ul> : <p className="px-5 py-6 text-sm text-ink-3">Nothing is waiting for you</p>}</section>}
        </div>
        <div className={rest.length && d.recent.length ? pair : "space-y-4"}>
          {rest.length > 0 && <section className={panel}><Head title="More figures" action={st && <Link className="link text-sm" href="/statement">Full statement</Link>} /><dl className="grid px-5 py-2 sm:grid-cols-2 sm:gap-x-10">{rest.map((x) => <div key={x.key} className="flex min-h-12 items-center justify-between gap-4 border-b py-2 last:border-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-0"><dt className="text-sm text-ink-2">{name(x)}{x.note && x.note !== month && <span className="block text-[13px] text-ink-3">{x.note}</span>}</dt><dd>{x.v}</dd></div>)}</dl></section>}
          {d.recent.length > 0 && <section className={panel}><Head title="Recent activity" action={<Link className="link text-sm" href="/audit">See all</Link>} /><ul className="divide-y">{d.recent.map((a) => <li key={a.id} className="px-5 py-3 text-sm">{actionLabel(a.action)}<span className="block truncate text-[13px] text-ink-3">{[/^[a-z_.]+$/.test(a.label) ? "" : a.label, a.userName, formatInstant(a.createdAt, c.school.timezone)].filter(Boolean).join(", ")}</span></li>)}</ul></section>}
        </div>
      </div>
      {c.role.key === "teacher" && <Button asChild variant="outline" className="mt-4"><Link href="/students">Open my class</Link></Button>}
    </Page>
  );
}
