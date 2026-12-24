import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { DefaultersData, StatementData } from "@/lib/docs/data";
import { addMonths, formatMonth, monthEnd, monthOf, monthStart } from "@/lib/dates";
import { phoneKey } from "@/lib/utils";
import { withoutSlip } from "./staff";
import * as s from "../db/schema";
import { can, need, type Ctx } from "../context";
import { schoolBlock } from "./challans";

const between = (col: SQL | typeof s.ledger.date | typeof s.cashbook.date, from: string, to: string) => sql`${col} between ${from} and ${to}`;
const cs = (...k: s.CashSource[]) => sql`${s.cashbook.source} in (select value from json_each(${JSON.stringify(k)}))`;

export type RecoveryFilter = { q?: string; classId?: string; sectionId?: string; month?: string; dueBefore?: string; min?: number; status?: string; custom?: Record<string, string> };
/** Everyone who owes money. The balance is the ledger sum; the unpaid months come from challans and their payments. */
export async function recovery(ctx: Ctx, f: RecoveryFilter = {}) {
  need(ctx, "reports.view");
  const t = ctx.db.tenantId, w: (SQL | undefined)[] = [];
  if (f.classId) w.push(eq(s.students.classId, f.classId));
  if (f.sectionId) w.push(eq(s.students.sectionId, f.sectionId));
  if (f.q?.trim()) { const p = `%${f.q.trim().replace(/[%_\\]/g, (c) => "\\" + c)}%`, ph = phoneKey(f.q); w.push(sql`(${s.students.name} like ${p} escape '\\' or ${s.students.admissionNo} like ${p} escape '\\' or ${s.guardians.name} like ${p} escape '\\'${ph && ph.length > 3 ? sql` or ${s.guardians.phoneDigits} like ${`%${ph}%`}` : sql``})`); }
  for (const [k, v] of Object.entries(f.custom ?? {})) if (v) w.push(sql`json_extract(${s.students.custom}, ${`$."${k.replace(/"/g, "")}"`}) = ${v}`);
  const [people, open, bal] = await Promise.all([
    ctx.db.select({ id: s.students.id, name: s.students.name, admissionNo: s.students.admissionNo, status: s.students.status, classId: s.students.classId, className: s.classes.name, sort: s.classes.sortOrder, section: s.sections.name, fatherName: s.guardians.name, contact: s.guardians.phone }, s.students, {
      join: [[s.classes, eq(s.classes.id, s.students.classId)], [s.sections, eq(s.sections.id, s.students.sectionId)], [s.studentGuardians, and(eq(s.studentGuardians.studentId, s.students.id), eq(s.studentGuardians.relation, "father"))!], [s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]], where: and(...w), orderBy: [asc(s.classes.sortOrder), asc(s.students.name)],
    }),
    ctx.db.select({ studentId: s.challans.studentId, month: s.challans.month, dueDate: s.challans.dueDate, net: s.challans.netPaisa, paid: sql<number>`coalesce((select sum(a.amount_paisa) from payment_allocations a where a.tenant_id = ${t} and a.challan_id = challans.id), 0)` }, s.challans, { where: eq(s.challans.lifecycle, "ISSUED"), orderBy: [asc(s.challans.month)] }),
    ctx.db.select({ id: s.ledger.studentId, v: sql<number>`sum(${s.ledger.amountPaisa})`, before: sql<number>`sum(case when ${s.ledger.month} < ${monthOf(ctx.today)} or ${s.ledger.amountPaisa} < 0 then ${s.ledger.amountPaisa} else 0 end)` }, s.ledger, { groupBy: [s.ledger.studentId], having: sql`sum(${s.ledger.amountPaisa}) > 0` }),
  ]);
  const unpaid = new Map<string, typeof open>(); for (const c of open) if (c.paid < c.net) unpaid.set(c.studentId, [...(unpaid.get(c.studentId) ?? []), c]);
  const owes = new Map(bal.map((b) => [b.id, b]));
  const rows = people.flatMap((p) => {
    const b = owes.get(p.id), list = unpaid.get(p.id) ?? [];
    if (!b || b.v < (f.min ?? 1)) return [];
    if (f.month && !list.some((c) => c.month === f.month)) return [];
    if (f.dueBefore && !list.some((c) => c.dueDate <= f.dueBefore!)) return [];
    const overdue = list.some((c) => c.dueDate < ctx.today), partial = list.some((c) => c.paid > 0), status = overdue ? "OVERDUE" : partial ? "PARTIAL" : "UNPAID";
    if (f.status && (f.status === "PARTIAL" ? !partial : f.status !== status)) return [];
    return [{ ...p, months: list.map((c) => c.month), oldestDue: list[0]?.dueDate ?? null, status, partial, outstandingPaisa: b.v, previousPaisa: Math.max(0, Math.min(b.v, b.before)) }];
  });
  const byClass = new Map<string, { name: string; students: number; paisa: number }>();
  for (const r of rows) { const c = byClass.get(r.classId) ?? { name: r.className ?? "No class", students: 0, paisa: 0 }; c.students++; c.paisa += r.outstandingPaisa; byClass.set(r.classId, c); }
  return { rows, count: rows.length, totalPaisa: rows.reduce((a, r) => a + r.outstandingPaisa, 0), previousPaisa: rows.reduce((a, r) => a + r.previousPaisa, 0), byClass: [...byClass.values()] };
}
export async function defaultersData(ctx: Ctx, f: RecoveryFilter): Promise<DefaultersData> {
  const r = await recovery(ctx, f);
  return { school: schoolBlock(ctx), subtitle: `As of ${ctx.today}${f.month ? `, unpaid for ${formatMonth(f.month)}` : ""}`, totalPaisa: r.totalPaisa, rows: r.rows.map((x) => ({ admissionNo: x.admissionNo, name: x.name, fatherName: x.fatherName ?? "", contact: x.contact ?? "", className: [x.className, x.section].filter(Boolean).join(" "), months: x.months.map((m) => formatMonth(m).replace(/^(\w{3})\w*/, "$1")).join(", "), outstandingPaisa: x.outstandingPaisa })) };
}
export async function accountBalances(ctx: Ctx, from: string, to: string) {
  need(ctx, "cashbook.view", "reports.view");
  const [acc, sums] = await Promise.all([ctx.db.list(s.accounts, { orderBy: asc(s.accounts.sortOrder) }), ctx.db.select({
    id: s.cashbook.accountId, opening: sql<number>`sum(case when ${s.cashbook.date} < ${from} then ${s.cashbook.amountPaisa} else 0 end)`,
    in: sql<number>`sum(case when ${s.cashbook.date} >= ${from} and ${s.cashbook.amountPaisa} > 0 then ${s.cashbook.amountPaisa} else 0 end)`, out: sql<number>`sum(case when ${s.cashbook.date} >= ${from} and ${s.cashbook.amountPaisa} < 0 then -${s.cashbook.amountPaisa} else 0 end)`,
  }, s.cashbook, { where: sql`${s.cashbook.date} <= ${to}`, groupBy: [s.cashbook.accountId] })]);
  return acc.map((a) => { const x = sums.find((y) => y.id === a.id) ?? { opening: 0, in: 0, out: 0 }; return { id: a.id, name: a.name, kind: a.kind, active: a.active, openingPaisa: x.opening, inPaisa: x.in, outPaisa: x.out, closingPaisa: x.opening + x.in - x.out }; }).filter((a) => a.active || a.closingPaisa || a.inPaisa || a.outPaisa);
}
export async function cashbookEntries(ctx: Ctx, from: string, to: string, accountId?: string, q?: string) {
  need(ctx, "cashbook.view");
  return ctx.db.select({ id: s.cashbook.id, date: s.cashbook.date, description: s.cashbook.description, source: s.cashbook.source, account: s.accounts.name, amountPaisa: s.cashbook.amountPaisa, createdAt: s.cashbook.createdAt }, s.cashbook, { join: [[s.accounts, eq(s.accounts.id, s.cashbook.accountId)]], where: and(between(s.cashbook.date, from, to), accountId ? eq(s.cashbook.accountId, accountId) : undefined, q?.trim() ? sql`instr(lower(${s.cashbook.description}), ${q.trim().toLowerCase()}) > 0` : undefined), orderBy: [desc(s.cashbook.date), desc(s.cashbook.createdAt)], limit: 1000 });
}
async function feeTotals(ctx: Ctx, from: string, to: string) {
  const r = await ctx.db.select({ kind: s.ledger.kind, v: sql<number>`sum(${s.ledger.amountPaisa})` }, s.ledger, { where: between(s.ledger.date, from, to), groupBy: [s.ledger.kind] }), v = (k: string) => r.find((x) => x.kind === k)?.v ?? 0;
  return { billedPaisa: v("challan") + v("late_fee") + v("void"), receivedPaisa: -(v("payment") + v("payment_reversal")) };
}
async function salaryTotals(ctx: Ctx, from: string, to: string) {
  const [paid, due, settled] = await Promise.all([
    ctx.db.sum(s.cashbook, s.cashbook.amountPaisa, and(cs("salary", "salary_reversal"), between(s.cashbook.date, from, to))),
    ctx.db.sum(s.salaryRecords, s.salaryRecords.netPaisa, sql`${s.salaryRecords.month} <= ${monthOf(to)}`),
    ctx.db.sum(s.cashbook, s.cashbook.amountPaisa, and(cs("salary", "salary_reversal"), sql`${s.cashbook.date} <= ${to}`)),
  ]);
  return { salariesPaidPaisa: -paid, salariesPendingPaisa: Math.max(0, due + settled) };
}
export async function expensesByCategory(ctx: Ctx, from: string, to: string) {
  need(ctx, "reports.view", "expenses.manage");
  const rows = await ctx.db.select({ name: s.expenseCategories.name, v: sql<number>`-sum(${s.cashbook.amountPaisa})` }, s.cashbook, { join: [[s.expenses, eq(s.expenses.id, s.cashbook.sourceId)], [s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId)]], where: and(cs("expense", "expense_reversal"), between(s.cashbook.date, from, to)), groupBy: [s.expenseCategories.id] });
  return rows.filter((r) => r.v !== 0).map((r) => ({ name: r.name ?? "Other", amountPaisa: r.v })).sort((a, b) => b.amountPaisa - a.amountPaisa);
}
export async function statement(ctx: Ctx, from: string, to: string): Promise<StatementData> {
  need(ctx, "reports.view");
  const t = ctx.db.tenantId;
  const [fees, outstanding, partial, sal, expenses, accounts] = await Promise.all([
    feeTotals(ctx, from, to), ctx.db.sum(s.ledger, s.ledger.amountPaisa, sql`${s.ledger.date} <= ${to}`),
    // Challans that had some, but not all, of their money in by the end of the period.
    ctx.db.select({ id: s.challans.id, paid: sql<number>`(select coalesce(sum(a.amount_paisa), 0) from payment_allocations a join payments p on p.id = a.payment_id and p.tenant_id = ${t} where a.tenant_id = ${t} and a.challan_id = challans.id and p.date <= ${to})` }, s.challans, { where: and(eq(s.challans.lifecycle, "ISSUED"), sql`(select coalesce(sum(a.amount_paisa), 0) from payment_allocations a join payments p on p.id = a.payment_id and p.tenant_id = ${t} where a.tenant_id = ${t} and a.challan_id = challans.id and p.date <= ${to}) between 1 and ${s.challans.netPaisa} - 1`) }),
    salaryTotals(ctx, from, to), expensesByCategory(ctx, from, to), accountBalances(ctx, from, to),
  ]);
  return { school: schoolBlock(ctx), from, to, ...fees, outstandingPaisa: outstanding, partialPaisa: partial.reduce((a, p) => a + p.paid, 0), partialCount: partial.length, ...sal, expenses, expensesPaisa: expenses.reduce((a, e) => a + e.amountPaisa, 0), accounts: accounts.map(({ name, openingPaisa, inPaisa, outPaisa, closingPaisa }) => ({ name, openingPaisa, inPaisa, outPaisa, closingPaisa })), netPaisa: accounts.reduce((a, x) => a + x.inPaisa - x.outPaisa, 0) };
}
/** Financial figures are left out entirely for roles that may not see them. */
export async function dashboard(ctx: Ctx) {
  need(ctx, "students.view");
  const m = monthOf(ctx.today), from = monthStart(m), to = monthEnd(m), fin = can(ctx, "reports.view"), start = monthStart(addMonths(m, -5));
  const bills = can(ctx, "challans.manage"), t = ctx.db.tenantId;
  const [students, classes, staff, trend, st, pending, recent, checklist, drafts, unbilled, overdue, slips] = await Promise.all([
    ctx.db.count(s.students, eq(s.students.status, "active")),
    ctx.db.select({ v: sql<number>`count(*)` }, s.classes, { join: [[s.academicSessions, eq(s.academicSessions.id, s.classes.sessionId)]], where: and(eq(s.classes.active, true), eq(s.academicSessions.status, "active")) }).then((r) => r[0].v),
    ctx.db.count(s.staff, eq(s.staff.status, "active")),
    fin ? ctx.db.select({ month: sql<string>`substr(${s.ledger.date}, 1, 7)`, billed: sql<number>`sum(case when ${s.ledger.kind} in ('challan','late_fee','void') then ${s.ledger.amountPaisa} else 0 end)`, received: sql<number>`-sum(case when ${s.ledger.kind} in ('payment','payment_reversal') then ${s.ledger.amountPaisa} else 0 end)` }, s.ledger, { where: between(s.ledger.date, start, to), groupBy: [sql`substr(${s.ledger.date}, 1, 7)`] }) : null,
    fin ? statement(ctx, from, to) : null, can(ctx, "payments.approve") ? ctx.db.count(s.payments, eq(s.payments.state, "PENDING")) : 0,
    can(ctx, "audit.view") ? ctx.db.list(s.auditLog, { orderBy: desc(s.auditLog.createdAt), limit: 6 }) : [],
    can(ctx, "settings.manage") && !ctx.settings.checklistDismissed ? Promise.all([ctx.db.count(s.auditLog, sql`${s.auditLog.action} like 'component.%'`), ctx.db.count(s.templateVersions, sql`${s.templateVersions.version} > 1`)]) : null,
    bills ? ctx.db.count(s.challans, and(eq(s.challans.lifecycle, "DRAFT"), eq(s.challans.month, m))) : 0,
    bills ? ctx.db.count(s.students, and(eq(s.students.status, "active"), sql`not exists (select 1 from challans c where c.tenant_id = ${t} and c.student_id = students.id and c.month = ${m} and c.lifecycle <> 'VOID')`)) : 0,
    fin ? ctx.db.count(s.challans, and(eq(s.challans.lifecycle, "ISSUED"), sql`${s.challans.dueDate} < ${ctx.today}`, sql`${s.challans.netPaisa} > coalesce((select sum(a.amount_paisa) from payment_allocations a where a.tenant_id = ${t} and a.challan_id = challans.id), 0)`)) : 0,
    can(ctx, "staff.manage") ? ctx.db.count(s.staff, withoutSlip(ctx, m)) : 0,
  ]);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(m, i - 5)), acc = async () => (st ? accountBalances(ctx, from, to) : []), a = await acc();
  return {
    month: m, students, classes, staff, recent, st, todo: { pending, drafts, unbilled, overdue, slips }, cashPaisa: a.filter((x) => x.kind === "cash").reduce((t, x) => t + x.closingPaisa, 0), bankPaisa: a.filter((x) => x.kind === "bank").reduce((t, x) => t + x.closingPaisa, 0),
    trend: trend && months.map((k) => { const r = trend.find((x) => x.month === k); return { month: k, billed: r?.billed ?? 0, received: r?.received ?? 0 }; }),
    checklist: checklist && { logo: !!ctx.school.logoKey, components: checklist[0] > 0, layout: checklist[1] > 0, class: classes > 0, student: students > 0 },
  };
}
