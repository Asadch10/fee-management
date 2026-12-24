import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { draftSchema, dueDateSchema, dueDatesSchema, GenerateInput, voidSchema } from "@/schemas";
import { onlinePayment, type ChallanSnapshot, type PaymentBlock, type SchoolBlock } from "@/lib/docs/data";
import { addDays, formatDate, monthOf } from "@/lib/dates";
import { computeCharges, versionFor } from "@/lib/fees";
import { formatMoney, percentOf } from "@/lib/money";
import { AppError, newId } from "@/lib/utils";
import * as s from "../db/schema";
import { inList, type Stmt } from "../db/tenant-db";
import { audit, commit, need, type Ctx } from "../context";
import { activeSession } from "./config";
import { childOrders } from "./students";
import { defaultTemplate, latestVersion } from "./templates";

export const schoolBlock = (ctx: Ctx): SchoolBlock => ({ name: ctx.school.name, address: ctx.school.address, phone: ctx.school.phone, email: ctx.school.email, logoKey: ctx.school.logoKey, signatureKey: ctx.school.signatureKey });
export async function paidByChallan(ctx: Ctx, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await ctx.db.select({ id: s.allocations.challanId, v: sql<number>`sum(${s.allocations.amountPaisa})` }, s.allocations, { where: inList(s.allocations.challanId, ids), groupBy: [s.allocations.challanId] });
  return new Map(rows.map((r) => [r.id, r.v]));
}
/** Always summed from the ledger. There is no stored balance anywhere. */
export async function balances(ctx: Ctx, studentIds: string[]): Promise<Map<string, number>> {
  if (!studentIds.length) return new Map();
  const rows = await ctx.db.select({ id: s.ledger.studentId, v: sql<number>`sum(${s.ledger.amountPaisa})` }, s.ledger, { where: inList(s.ledger.studentId, studentIds), groupBy: [s.ledger.studentId] });
  return new Map(rows.map((r) => [r.id, r.v]));
}
/** What a set of students would be billed for a month, from the fee version in force then. */
export async function chargesFor(ctx: Ctx, students: (typeof s.students.$inferSelect)[], month: string, extras: s.ChallanLine[] = []) {
  const ids = students.map((x) => x.id);
  const [components, discountTypes, versions, orders, past] = await Promise.all([
    ctx.db.list(s.feeComponents), ctx.db.list(s.discountTypes), ctx.db.list(s.feeVersions, { where: inList(s.feeVersions.studentId, ids) }),
    childOrders(ctx, [...new Set(students.flatMap((x) => (x.familyId ? [x.familyId] : [])))]),
    ctx.db.select({ studentId: s.challans.studentId, sessionId: s.challans.sessionId, lines: s.challans.lines }, s.challans, { where: and(inList(s.challans.studentId, ids), sql`${s.challans.lifecycle} <> 'VOID'`) }),
  ]);
  return new Map(students.map((st) => {
    const v = versionFor(versions.filter((x) => x.studentId === st.id), month);
    const billedOneTime = new Set(past.filter((p) => p.studentId === st.id && p.sessionId === st.sessionId).flatMap((p) => p.lines.flatMap((l) => (l.componentId ? [l.componentId] : []))));
    return [st.id, { version: v, ...computeCharges({ items: v?.items ?? [], discounts: v?.discounts ?? [], components, discountTypes, childOrder: orders.get(st.id) ?? null, billedOneTime, extras }) }];
  }));
}

export async function createJob(ctx: Ctx, i: GenerateInput) {
  need(ctx, "challans.manage");
  const sess = await activeSession(ctx);
  const rows = await ctx.db.select({ id: s.students.id }, s.students, {
    where: and(eq(s.students.status, "active"), eq(s.students.sessionId, sess.id), i.scope === "class" || i.scope === "section" ? eq(s.students.classId, i.classId!) : undefined, i.scope === "section" ? eq(s.students.sectionId, i.sectionId!) : undefined, i.scope === "students" ? inList(s.students.id, i.studentIds) : undefined),
    orderBy: [asc(s.students.classId), asc(s.students.name)],
  });
  if (!rows.length) throw new AppError("No active students match");
  const id = newId();
  await commit(ctx, [ctx.db.insert(s.generationJobs, { id, params: i, studentIds: rows.map((r) => r.id), skipped: [], userId: ctx.user.id }), audit(ctx, { action: "challan.generate", entity: "job", entityId: id, label: `${i.month}, ${rows.length} students`, new: i })]);
  return { id, total: rows.length };
}
const STEP = 25;
/** One slice of a job. The browser calls this until it is done; a job that was interrupted resumes at its cursor. */
export async function stepJob(ctx: Ctx, jobId: string) {
  need(ctx, "challans.manage");
  const job = await ctx.db.get(s.generationJobs, jobId, "Job"), total = job.studentIds.length;
  if (job.status === "done") return { done: total, total, created: job.created, skipped: job.skipped, finished: true };
  const slice = job.studentIds.slice(job.cursor, job.cursor + STEP), i = job.params;
  const [students, existing, tpl] = await Promise.all([
    ctx.db.list(s.students, { where: inList(s.students.id, slice) }),
    ctx.db.select({ studentId: s.challans.studentId }, s.challans, { where: and(inList(s.challans.studentId, slice), eq(s.challans.month, i.month), sql`${s.challans.lifecycle} <> 'VOID'`) }),
    defaultTemplate(ctx, "challan"),
  ]);
  const has = new Set(existing.map((e) => e.studentId)), skipped = [...job.skipped], todo = students.filter((x) => !has.has(x.id));
  for (const x of slice) if (has.has(x)) skipped.push({ studentId: x, reason: "Already has a challan for this month" });
  const charges = await chargesFor(ctx, todo, i.month, i.extras.map((e) => ({ componentId: null, label: e.label, glLabel: e.label, amountPaisa: e.amountPaisa }))), bal = i.includePrevious ? await balances(ctx, todo.map((x) => x.id)) : new Map<string, number>();
  const stmts: Stmt[] = []; let created = 0;
  for (const st of todo) {
    const c = charges.get(st.id)!;
    if (!c.lines.length) { skipped.push({ studentId: st.id, reason: "No fee is set for this month" }); continue; }
    const extra = Math.min(i.extraDiscountPaisa, c.netPaisa), discounts = extra ? [...c.discounts, { discountTypeId: null, label: i.extraDiscountLabel ?? "Discount", amountPaisa: extra }] : c.discounts;
    stmts.push(ctx.db.insert(s.challans, { id: newId(), studentId: st.id, sessionId: st.sessionId, classId: st.classId, sectionId: st.sectionId, month: i.month, dueDate: i.dueDate, lines: c.lines, discounts, netPaisa: c.netPaisa - extra, includePrevious: i.includePrevious, previousPaisa: bal.get(st.id) ?? 0, notes: i.notes, feeVersionId: c.version?.id ?? null, templateId: tpl.template.id, jobId, createdBy: ctx.user.id }));
    created++;
  }
  const cursor = job.cursor + slice.length, finished = cursor >= total;
  stmts.push(ctx.db.update(s.generationJobs, { cursor, created: job.created + created, skipped, status: finished ? "done" : "running" }, and(eq(s.generationJobs.id, jobId), eq(s.generationJobs.cursor, job.cursor))!));
  await commit(ctx, stmts);
  return { done: cursor, total, created: job.created + created, skipped, finished };
}
export async function updateDraft(ctx: Ctx, i: z.output<typeof draftSchema>) {
  need(ctx, "challans.manage");
  const c = await ctx.db.get(s.challans, i.challanId, "Challan");
  if (c.lifecycle !== "DRAFT") throw new AppError("An issued challan cannot be edited. Void it and reissue.", 409);
  const t = await ctx.db.get(s.templates, i.templateId, "Template");
  if (t.type !== "challan" || t.archived) throw new AppError("Choose an active challan template");
  const sum = (x: { amountPaisa: number }[]) => x.reduce((a, b) => a + b.amountPaisa, 0), next = { dueDate: i.dueDate, templateId: i.templateId, includePrevious: i.includePrevious, notes: i.notes, lines: i.lines, discounts: i.discounts.filter((d) => d.amountPaisa > 0), netPaisa: sum(i.lines) - sum(i.discounts) };
  await commit(ctx, [
    ctx.db.update(s.challans, { ...next, previousPaisa: i.includePrevious ? (await balances(ctx, [c.studentId])).get(c.studentId) ?? 0 : 0 }, and(eq(s.challans.id, c.id), eq(s.challans.lifecycle, "DRAFT"))!),
    audit(ctx, { action: "challan.edit", entity: "challan", entityId: c.id, label: `Draft for ${c.month}`, old: { dueDate: c.dueDate, lines: c.lines, discounts: c.discounts, netPaisa: c.netPaisa, notes: c.notes }, new: next }),
  ]);
}
/** How parents can pay online right now. Challans print this live; the copy in a snapshot only records what it was at issue. */
export async function paymentBlock(ctx: Ctx): Promise<PaymentBlock | undefined> {
  const m = await ctx.db.find(s.paymentMethods, and(eq(s.paymentMethods.kind, "online"), eq(s.paymentMethods.active, true))!);
  return m?.showQr && m.qrKey ? onlinePayment(m.qrKey, ctx.settings.whatsapp.number) : undefined;
}
function lateFeeText(ctx: Ctx, dueDate: string) {
  const r = ctx.settings.lateFee;
  return r.enabled ? `A late fee of ${r.type === "fixed" ? formatMoney(r.value) : `${r.value / 100}%`} is added if unpaid after ${formatDate(addDays(dueDate, r.graceDays))}.` : "";
}
/** What an issued challan says today: its snapshot, with the due date it has now. A new date also moves the late fee warning. */
export const currentSnapshot = (ctx: Ctx, c: typeof s.challans.$inferSelect, snap: ChallanSnapshot): ChallanSnapshot => (c.dueDate === snap.dueDate ? snap : { ...snap, dueDate: c.dueDate, lateFeeText: lateFeeText(ctx, c.dueDate) });
export async function buildSnapshots(ctx: Ctx, list: (typeof s.challans.$inferSelect)[]): Promise<Map<string, ChallanSnapshot>> {
  const ids = [...new Set(list.map((c) => c.studentId))];
  const [payment, people, bal, late] = await Promise.all([
    paymentBlock(ctx),
    ctx.db.select({ id: s.students.id, name: s.students.name, code: s.students.code, admissionNo: s.students.admissionNo, father: s.guardians.name }, s.students, { join: [[s.studentGuardians, and(eq(s.studentGuardians.studentId, s.students.id), eq(s.studentGuardians.relation, "father"))!], [s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]], where: inList(s.students.id, ids) }),
    balances(ctx, ids),
    ctx.db.select({ id: s.ledger.studentId, v: sql<number>`sum(${s.ledger.amountPaisa})` }, s.ledger, { where: and(inList(s.ledger.studentId, ids), eq(s.ledger.kind, "late_fee")), groupBy: [s.ledger.studentId] }),
  ]);
  const [classes, sections] = await Promise.all([ctx.db.list(s.classes, { where: inList(s.classes.id, [...new Set(list.map((c) => c.classId))]) }), ctx.db.list(s.sections, { where: inList(s.sections.id, [...new Set(list.flatMap((c) => (c.sectionId ? [c.sectionId] : [])))]) })]);
  return new Map(list.map((c) => {
    const p = people.find((x) => x.id === c.studentId)!, previous = c.includePrevious ? bal.get(c.studentId) ?? 0 : 0, lateSum = late.find((x) => x.id === c.studentId)?.v ?? 0;
    return [c.id, {
      school: schoolBlock(ctx), student: { name: p.name, code: p.code, admissionNo: p.admissionNo, fatherName: p.father ?? "", className: classes.find((x) => x.id === c.classId)?.name ?? "", section: sections.find((x) => x.id === c.sectionId)?.name ?? "" },
      month: c.month, issueDate: ctx.today, dueDate: c.dueDate, lines: c.lines, discounts: c.discounts, netPaisa: c.netPaisa, previousPaisa: previous, lateFeePaisa: Math.max(0, Math.min(previous, lateSum)), totalPaisa: Math.max(0, c.netPaisa + previous),
      lateFeeText: lateFeeText(ctx, c.dueDate), notes: c.notes ?? "", ...(payment ? { payment } : {}),
    }];
  }));
}
/** Freezes each challan with its number, billed data and template version, and posts one CHARGE. Up to 10 per call. */
export async function issueChallans(ctx: Ctx, ids: string[]) {
  need(ctx, "challans.manage");
  if (ids.length > 10) throw new AppError("Issue at most 10 challans per request");
  const list = (await ctx.db.list(s.challans, { where: inList(s.challans.id, ids) })).filter((c) => c.lifecycle === "DRAFT"), snaps = await buildSnapshots(ctx, list), versions = new Map<string, string>();
  for (const t of new Set(list.map((c) => c.templateId))) versions.set(t, (await latestVersion(ctx, t)).id);
  for (const c of list) {
    const n = ctx.db.number("challan", ctx.settings.numbering.challan, ctx.today), snap = snaps.get(c.id)!;
    await commit(ctx, [
      n.take,
      ctx.db.update(s.challans, { lifecycle: "ISSUED", number: n.value, snapshot: snap, previousPaisa: snap.previousPaisa, templateVersionId: versions.get(c.templateId)!, issuedAt: Date.now(), issuedBy: ctx.user.id }, and(eq(s.challans.id, c.id), eq(s.challans.lifecycle, "DRAFT"))!),
      ctx.db.insert(s.ledger, { id: newId(), studentId: c.studentId, sessionId: c.sessionId, type: "CHARGE", kind: "challan", amountPaisa: c.netPaisa, challanId: c.id, onceKey: `issue:${c.id}`, month: c.month, date: ctx.today, note: `Challan for ${c.month}`, userId: ctx.user.id }),
      audit(ctx, { action: "challan.issue", entity: "challan", entityId: c.id, label: snap.student.name, new: { month: c.month, netPaisa: c.netPaisa, totalPaisa: snap.totalPaisa } }),
    ]);
  }
  return list.length;
}
/** Gives an unpaid challan another due date. Overdue status, recovery and late fees all read this date, so they follow it. */
export async function changeDueDate(ctx: Ctx, i: z.output<typeof dueDateSchema>) {
  need(ctx, "challans.manage");
  const c = await ctx.db.get(s.challans, i.challanId, "Challan");
  if (c.lifecycle !== "ISSUED") throw new AppError(c.lifecycle === "VOID" ? "This challan is void" : "Change the date in the draft itself");
  if (i.dueDate < ctx.today) throw new AppError("Choose today or a later date");
  if (i.dueDate === c.dueDate) throw new AppError("That is already the due date");
  if (((await paidByChallan(ctx, [c.id])).get(c.id) ?? 0) >= c.netPaisa) throw new AppError("This challan is already paid");
  await commit(ctx, [
    ctx.db.update(s.challans, { dueDate: i.dueDate }, and(eq(s.challans.id, c.id), eq(s.challans.lifecycle, "ISSUED"))!),
    audit(ctx, { action: "challan.due", entity: "challan", entityId: c.id, label: c.number!, old: { dueDate: c.dueDate }, new: { dueDate: i.dueDate } }),
  ]);
}
/** The same change for many challans at once. Paid, draft and void ones are left alone. */
export async function changeDueDates(ctx: Ctx, i: z.output<typeof dueDatesSchema>) {
  need(ctx, "challans.manage");
  if (i.dueDate < ctx.today) throw new AppError("Choose today or a later date");
  const list = await ctx.db.list(s.challans, { where: and(eq(s.challans.lifecycle, "ISSUED"), i.ids.length ? inList(s.challans.id, i.ids) : and(eq(s.challans.month, i.month), i.classId ? eq(s.challans.classId, i.classId) : undefined)), limit: 3000 });
  const paid = await paidByChallan(ctx, list.map((c) => c.id)), owed = list.filter((c) => (paid.get(c.id) ?? 0) < c.netPaisa), move = owed.filter((c) => c.dueDate !== i.dueDate);
  if (!move.length) throw new AppError(owed.length ? "These challans already have that due date" : "There are no unpaid challans here");
  const cls = !i.ids.length && i.classId ? (await ctx.db.get(s.classes, i.classId, "Class")).name : i.ids.length ? "chosen" : "all classes", old = Object.fromEntries(move.map((c) => [c.number!, c.dueDate]));
  await commit(ctx, [
    ctx.db.update(s.challans, { dueDate: i.dueDate }, and(inList(s.challans.id, move.map((c) => c.id)), eq(s.challans.lifecycle, "ISSUED"))!),
    audit(ctx, { action: "challan.due", entity: "challan", entityId: i.month, label: `${move.length} ${move.length === 1 ? "challan" : "challans"}, ${cls}`, old, new: { dueDate: i.dueDate } }),
  ]);
  return move.length;
}
export async function voidChallan(ctx: Ctx, i: z.output<typeof voidSchema>) {
  need(ctx, "challans.manage");
  const c = await ctx.db.get(s.challans, i.challanId, "Challan");
  if (c.lifecycle === "VOID") throw new AppError("This challan is already void");
  if ((await paidByChallan(ctx, [c.id])).get(c.id)) throw new AppError("Reverse the payments on this challan before voiding it", 409);
  if (await ctx.db.count(s.payments, and(eq(s.payments.challanId, c.id), eq(s.payments.state, "PENDING")))) throw new AppError("A payment on this challan is waiting for approval. Decide it first.", 409);
  const stmts: Stmt[] = [ctx.db.update(s.challans, { lifecycle: "VOID", voidedAt: Date.now(), voidReason: i.reason }, and(eq(s.challans.id, c.id), eq(s.challans.lifecycle, c.lifecycle))!)];
  if (c.lifecycle === "ISSUED") stmts.push(ctx.db.insert(s.ledger, { id: newId(), studentId: c.studentId, sessionId: c.sessionId, type: "REVERSAL", kind: "void", amountPaisa: -c.netPaisa, challanId: c.id, onceKey: `void:${c.id}`, month: c.month, date: ctx.today, note: `Void ${c.number}: ${i.reason}`, userId: ctx.user.id }));
  let next: string | null = null;
  if (i.reissue) {
    next = newId();
    stmts.push(ctx.db.insert(s.challans, { id: next, studentId: c.studentId, sessionId: c.sessionId, classId: c.classId, sectionId: c.sectionId, month: c.month, dueDate: c.dueDate, lines: c.lines, discounts: c.discounts, netPaisa: c.netPaisa, includePrevious: c.includePrevious, previousPaisa: c.previousPaisa, notes: c.notes, feeVersionId: c.feeVersionId, templateId: c.templateId, replacesId: c.id, createdBy: ctx.user.id }));
  }
  stmts.push(audit(ctx, { action: "challan.void", entity: "challan", entityId: c.id, label: c.number ?? `Draft for ${c.month}`, old: c.lifecycle, new: "VOID", reason: i.reason }));
  await commit(ctx, stmts);
  return next;
}
/** Records a print and says whether it is a reprint, which carries the word "Duplicate". */
export async function recordPrint(ctx: Ctx, ids: string[]): Promise<Set<string>> {
  need(ctx, "fees.view");
  const before = new Set((await ctx.db.select({ id: s.challanPrints.challanId }, s.challanPrints, { where: inList(s.challanPrints.challanId, ids), groupBy: [s.challanPrints.challanId] })).map((r) => r.id));
  const issued = await ctx.db.select({ id: s.challans.id }, s.challans, { where: and(inList(s.challans.id, ids), sql`${s.challans.lifecycle} <> 'DRAFT'`) });
  await commit(ctx, issued.map((c) => ctx.db.insert(s.challanPrints, { id: newId(), challanId: c.id, userId: ctx.user.id })));
  return before;
}

/* ---------- late fees ---------- */
export async function lateFeeCandidates(ctx: Ctx) {
  need(ctx, "ledger.adjust");
  const r = ctx.settings.lateFee;
  if (!r.enabled) return [];
  const rows = await ctx.db.select({ id: s.challans.id, number: s.challans.number, studentId: s.challans.studentId, sessionId: s.challans.sessionId, name: s.students.name, net: s.challans.netPaisa, dueDate: s.challans.dueDate, paid: sql<number>`coalesce((select sum(a.amount_paisa) from payment_allocations a where a.tenant_id = ${ctx.db.tenantId} and a.challan_id = challans.id), 0)` }, s.challans, {
    join: [[s.students, eq(s.students.id, s.challans.studentId)]],
    where: and(eq(s.challans.lifecycle, "ISSUED"), sql`${s.challans.dueDate} < ${addDays(ctx.today, -r.graceDays)}`, sql`not exists (select 1 from ledger_entries l where l.tenant_id = ${ctx.db.tenantId} and l.once_key = 'late:' || challans.id)`), limit: 500,
  });
  return rows.filter((x) => x.paid < x.net).map((x) => ({ ...x, feePaisa: r.type === "fixed" ? r.value : percentOf(x.net - x.paid, r.value) })).filter((x) => x.feePaisa > 0);
}
/** Each overdue challan is charged once. Posting is idempotent through once_key. */
export async function runLateFees(ctx: Ctx) {
  const list = (await lateFeeCandidates(ctx)).slice(0, 80);
  if (!list.length) return 0;
  await commit(ctx, [
    ...list.map((c) => ctx.db.insert(s.ledger, { id: newId(), studentId: c.studentId, sessionId: c.sessionId, type: "CHARGE", kind: "late_fee", amountPaisa: c.feePaisa, challanId: c.id, onceKey: `late:${c.id}`, month: monthOf(ctx.today), date: ctx.today, note: `Late fee on ${c.number}`, userId: ctx.user.id })),
    audit(ctx, { action: "latefee.run", entity: "ledger", entityId: newId(), label: `${list.length} challans`, new: { rule: ctx.settings.lateFee, totalPaisa: list.reduce((a, b) => a + b.feePaisa, 0) } }),
  ]);
  return list.length;
}
