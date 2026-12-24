import { and, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { expenseSchema, openingSchema, salaryChangeSchema, salaryPaymentSchema, salaryRecordSchema, staffSchema, transferSchema } from "@/schemas";
import { OTHER } from "@/schemas";
import { formatDate, formatMonth, monthOf } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { AppError, newId } from "@/lib/utils";
import { openCnic, sealCnic } from "../crypto";
import * as s from "../db/schema";
import { inList, type Stmt } from "../db/tenant-db";
import { audit, can, commit, need, type Ctx } from "../context";
import { schoolBlock } from "./challans";
import { checkCustom } from "./students";
import { defaultTemplate } from "./templates";

const cash = (ctx: Ctx, v: { accountId: string; amountPaisa: number; source: s.CashSource; sourceId: string; onceKey: string; date: string; description: string }) => ctx.db.insert(s.cashbook, { id: newId(), ...v, userId: ctx.user.id });
async function usableMethod(ctx: Ctx, id: string, reference: string | null, date: string) {
  const m = await ctx.db.get(s.paymentMethods, id, "Payment method");
  if (!m.active) throw new AppError("That payment method is archived");
  if (m.requiresReference && !reference) throw new AppError(`${m.name} needs a reference number`);
  if (date > ctx.today) throw new AppError("The date cannot be in the future");
  return m;
}
/** Money added to and taken off the basic salary by its named lines. */
export const payTotals = (items: s.PayItem[]) => ({ allowancesPaisa: items.reduce((a, x) => a + (x.kind === "add" ? x.amountPaisa : 0), 0), deductionsPaisa: items.reduce((a, x) => a + (x.kind === "less" ? x.amountPaisa : 0), 0) });
/** Uses the designation typed on the form when the list does not have it yet. */
async function designationFor(ctx: Ctx, i: z.output<typeof staffSchema>): Promise<{ id: string | null; add: Stmt[] }> {
  if (i.designationId !== OTHER) { if (i.designationId) await ctx.db.get(s.designations, i.designationId, "Designation"); return { id: i.designationId, add: [] }; }
  const all = await ctx.db.list(s.designations, {}), same = all.find((d) => d.name.toLowerCase() === i.newDesignation!.toLowerCase()); if (same) return { id: same.id, add: [] };
  const id = newId(); return { id, add: [ctx.db.insert(s.designations, { id, name: i.newDesignation!, sortOrder: all.length })] };
}
export async function saveStaff(ctx: Ctx, id: string | null, i: z.output<typeof staffSchema>) {
  need(ctx, "staff.manage");
  const { cnic, salaryPaisa, custom, newDesignation: _n, ...rest } = i, des = await designationFor(ctx, i), data = { ...rest, designationId: des.id, custom: await checkCustom(ctx, "staff", custom) }, log = { ...i, cnic: cnic ? "changed" : undefined };
  const base = id ? (await ctx.db.get(s.staff, id, "Staff member")).salaryPaisa : salaryPaisa, t = payTotals(i.payItems);
  if (base + t.allowancesPaisa < t.deductionsPaisa) throw new AppError("Deductions are more than the salary");
  if (id) {
    const { cnicEnc: _e, cnicHash: _h, ...old } = await ctx.db.get(s.staff, id, "Staff member");
    await commit(ctx, [...des.add, ctx.db.update(s.staff, { ...data, ...(cnic ? await sealCnic(ctx.cnicKey, ctx.db.tenantId, cnic) : {}) }, eq(s.staff.id, id)), audit(ctx, { action: "staff.update", entity: "staff", entityId: id, label: i.name, old, new: { ...log, salaryPaisa: undefined } })]);
    return id;
  }
  const nid = newId(), n = ctx.db.number("staff", ctx.settings.numbering.staff, i.joiningDate);
  await commit(ctx, [n.take, ...des.add, ctx.db.insert(s.staff, { id: nid, code: n.value, ...data, salaryPaisa, ...(await sealCnic(ctx.cnicKey, ctx.db.tenantId, cnic)) }), ctx.db.insert(s.salaryHistory, { id: newId(), staffId: nid, salaryPaisa, effectiveMonth: monthOf(i.joiningDate), reason: "Starting salary", userId: ctx.user.id }), audit(ctx, { action: "staff.create", entity: "staff", entityId: nid, label: i.name, new: log })]);
  return nid;
}
export async function staffCnic(ctx: Ctx, m: typeof s.staff.$inferSelect) {
  need(ctx, "staff.view");
  return !m.cnicEnc ? null : can(ctx, "cnic.view") ? openCnic(ctx.cnicKey, ctx.db.tenantId, m.cnicEnc) : `•••••-•••${m.cnicLast!.slice(0, 3)}-${m.cnicLast!.slice(3)}`;
}
export async function changeSalary(ctx: Ctx, i: z.output<typeof salaryChangeSchema>) {
  need(ctx, "staff.manage");
  if (i.effectiveMonth < monthOf(ctx.today)) throw new AppError("A salary change applies from this month or later");
  const m = await ctx.db.get(s.staff, i.staffId, "Staff member");
  await commit(ctx, [ctx.db.update(s.staff, { salaryPaisa: i.salaryPaisa }, eq(s.staff.id, m.id)), ctx.db.insert(s.salaryHistory, { id: newId(), ...i, userId: ctx.user.id }), audit(ctx, { action: "salary.change", entity: "staff", entityId: m.id, label: m.name, old: m.salaryPaisa, new: i.salaryPaisa, reason: i.reason })]);
}
/** The salary in force for a month: the latest change effective on or before it. */
export function salaryFor(history: { effectiveMonth: string; createdAt: number; salaryPaisa: number }[], month: string) {
  return history.filter((h) => h.effectiveMonth <= month).sort((a, b) => (a.effectiveMonth === b.effectiveMonth ? b.createdAt - a.createdAt : a.effectiveMonth < b.effectiveMonth ? 1 : -1))[0]?.salaryPaisa ?? null;
}
/** Staff who should have a slip for a month and do not have one yet. */
export const withoutSlip = (ctx: Ctx, month: string) => and(sql`${s.staff.status} <> 'left'`, sql`substr(${s.staff.joiningDate}, 1, 7) <= ${month}`, sql`not exists (select 1 from salary_records r where r.tenant_id = ${ctx.db.tenantId} and r.staff_id = staff.id and r.month = ${month})`);
/** One command makes every missing slip of a month, from each person's salary, allowances and deductions. Safe to run again: existing slips are kept. */
export async function prepareSalaries(ctx: Ctx, month: string) {
  need(ctx, "staff.manage");
  if (month > monthOf(ctx.today)) throw new AppError(`Salary slips for ${formatMonth(month)} can be generated from ${formatDate(`${month}-01`)}`);
  const people = await ctx.db.list(s.staff, { where: withoutSlip(ctx, month), limit: 1000 });
  if (!people.length) throw new AppError("Everyone already has a salary slip for this month");
  const [hist, des] = await Promise.all([ctx.db.list(s.salaryHistory, { where: inList(s.salaryHistory.staffId, people.map((p) => p.id)), limit: 5000 }), ctx.db.list(s.designations, {})]);
  const rows = people.map((p) => {
    const basicPaisa = salaryFor(hist.filter((h) => h.staffId === p.id), month) ?? p.salaryPaisa, t = payTotals(p.payItems), netPaisa = basicPaisa + t.allowancesPaisa - t.deductionsPaisa;
    if (netPaisa < 0) throw new AppError(`The deductions of ${p.name} are more than the salary. Correct them first.`);
    return ctx.db.insert(s.salaryRecords, { id: newId(), staffId: p.id, month, basicPaisa, ...t, items: p.payItems, designation: des.find((d) => d.id === p.designationId)?.name ?? "", netPaisa, createdBy: ctx.user.id });
  });
  for (let i = 0; i < rows.length; i += 90) await commit(ctx, [...rows.slice(i, i + 90), ...(i + 90 >= rows.length ? [audit(ctx, { action: "salary.prepare", entity: "salary", entityId: month, label: `${formatMonth(month)}, ${people.length} staff` })] : [])]);
  return people.length;
}
export async function saveSalaryRecord(ctx: Ctx, i: z.output<typeof salaryRecordSchema>) {
  need(ctx, "staff.manage");
  const m = await ctx.db.get(s.staff, i.staffId, "Staff member"), old = await ctx.db.find(s.salaryRecords, and(eq(s.salaryRecords.staffId, i.staffId), eq(s.salaryRecords.month, i.month)));
  const { payItems, ...rest } = i, t = payTotals(payItems), row = { ...rest, ...t, items: payItems, netPaisa: i.basicPaisa + t.allowancesPaisa + i.bonusPaisa - t.deductionsPaisa - i.advancesPaisa };
  if (old && (await salaryPaid(ctx, [old.id])).get(old.id)) throw new AppError("Part of this salary is already paid. Reverse the payment before changing it.", 409);
  await commit(ctx, [old ? ctx.db.update(s.salaryRecords, row, eq(s.salaryRecords.id, old.id)) : ctx.db.insert(s.salaryRecords, { id: newId(), ...row, createdBy: ctx.user.id }), audit(ctx, { action: "salary.calculate", entity: "staff", entityId: m.id, label: `${m.name}, ${formatMonth(i.month)}`, old, new: row })]);
}
export async function salaryPaid(ctx: Ctx, recordIds: string[]): Promise<Map<string, number>> {
  if (!recordIds.length) return new Map();
  const r = await ctx.db.select({ id: s.salaryPayments.recordId, v: sql<number>`sum(${s.salaryPayments.amountPaisa})` }, s.salaryPayments, { where: and(inList(s.salaryPayments.recordId, recordIds), sql`${s.salaryPayments.reversedAt} is null`), groupBy: [s.salaryPayments.recordId] });
  return new Map(r.map((x) => [x.id, x.v]));
}
export async function paySalary(ctx: Ctx, i: z.output<typeof salaryPaymentSchema>) {
  need(ctx, "staff.manage");
  const rec = await ctx.db.get(s.salaryRecords, i.recordId, "Salary record"), m = await ctx.db.get(s.staff, rec.staffId), method = await usableMethod(ctx, i.methodId, i.reference, i.date), pending = rec.netPaisa - ((await salaryPaid(ctx, [rec.id])).get(rec.id) ?? 0);
  if (i.amountPaisa > pending) throw new AppError(`Only ${formatMoney(pending)} is still pending`, 409);
  const id = newId(), tpl = await defaultTemplate(ctx, "voucher"), n = ctx.db.number("voucher", ctx.settings.numbering.voucher, i.date), des = m.designationId ? (await ctx.db.find(s.designations, eq(s.designations.id, m.designationId)))?.name ?? "" : "";
  await commit(ctx, [
    n.take,
    ctx.db.insert(s.salaryPayments, { id, ...i, staffId: m.id, accountId: method.accountId, voucherNo: n.value, templateVersionId: tpl.version.id, userId: ctx.user.id, snapshot: { school: schoolBlock(ctx), date: i.date, staffName: m.name, staffCode: m.code, designation: rec.designation || des, month: rec.month, method: method.name, reference: i.reference ?? "", basicPaisa: rec.basicPaisa, allowancesPaisa: rec.allowancesPaisa, bonusPaisa: rec.bonusPaisa, deductionsPaisa: rec.deductionsPaisa, advancesPaisa: rec.advancesPaisa, netPaisa: rec.netPaisa, paidPaisa: i.amountPaisa, pendingPaisa: pending - i.amountPaisa } }),
    cash(ctx, { accountId: method.accountId, amountPaisa: -i.amountPaisa, source: "salary", sourceId: id, onceKey: `salary:${id}`, date: i.date, description: `Salary, ${m.name}, ${formatMonth(rec.month)}` }),
    audit(ctx, { action: "salary.pay", entity: "staff", entityId: m.id, label: `${m.name}, ${formatMoney(i.amountPaisa)}`, new: i }),
  ]);
  return id;
}
export async function reverseSalary(ctx: Ctx, id: string, why: string) {
  need(ctx, "staff.manage");
  const p = await ctx.db.get(s.salaryPayments, id, "Salary payment");
  if (p.reversedAt) throw new AppError("Already reversed", 409);
  await commit(ctx, [ctx.db.update(s.salaryPayments, { reversedAt: Date.now(), reversalReason: why }, eq(s.salaryPayments.id, id)), cash(ctx, { accountId: p.accountId, amountPaisa: p.amountPaisa, source: "salary_reversal", sourceId: id, onceKey: `salary-reverse:${id}`, date: ctx.today, description: `Reversed voucher ${p.voucherNo}` }), audit(ctx, { action: "salary.reverse", entity: "staff", entityId: p.staffId, label: `${p.voucherNo}, ${formatMoney(p.amountPaisa)}`, reason: why })]);
}

/* ---------- expenses and accounts ---------- */
export async function recordExpense(ctx: Ctx, i: z.output<typeof expenseSchema>) {
  need(ctx, "expenses.manage");
  const m = await usableMethod(ctx, i.methodId, "-", i.date), c = await ctx.db.get(s.expenseCategories, i.categoryId, "Category"), id = newId();
  if (i.receiptFileId) await ctx.db.get(s.files, i.receiptFileId, "Receipt");
  await commit(ctx, [ctx.db.insert(s.expenses, { id, ...i, accountId: m.accountId, recordedByName: ctx.user.name, userId: ctx.user.id }), cash(ctx, { accountId: m.accountId, amountPaisa: -i.amountPaisa, source: "expense", sourceId: id, onceKey: `expense:${id}`, date: i.date, description: `${c.name}: ${i.title}` }), audit(ctx, { action: "expense.record", entity: "expense", entityId: id, label: `${i.title}, ${formatMoney(i.amountPaisa)}`, new: i })]);
  return id;
}
export async function reverseExpense(ctx: Ctx, id: string, why: string) {
  need(ctx, "expenses.manage");
  const e = await ctx.db.get(s.expenses, id, "Expense");
  if (e.reversedAt) throw new AppError("Already reversed", 409);
  await commit(ctx, [ctx.db.update(s.expenses, { reversedAt: Date.now(), reversedOn: ctx.today, reversalReason: why }, eq(s.expenses.id, id)), cash(ctx, { accountId: e.accountId, amountPaisa: e.amountPaisa, source: "expense_reversal", sourceId: id, onceKey: `expense-reverse:${id}`, date: ctx.today, description: `Reversed expense: ${e.title}` }), audit(ctx, { action: "expense.reverse", entity: "expense", entityId: id, label: `${e.title}, ${formatMoney(e.amountPaisa)}`, reason: why })]);
}
/** Both sides set moves money between accounts. One side set is a deposit from, or withdrawal to, outside the school. */
export async function recordTransfer(ctx: Ctx, i: z.output<typeof transferSchema>) {
  need(ctx, "cashbook.manage");
  if (i.date > ctx.today) throw new AppError("The date cannot be in the future");
  const id = newId(), out: Stmt[] = [ctx.db.insert(s.transfers, { id, ...i, userId: ctx.user.id })];
  for (const [acc, sign] of [[i.fromAccountId, -1], [i.toAccountId, 1]] as const) if (acc) { await ctx.db.get(s.accounts, acc, "Account"); out.push(cash(ctx, { accountId: acc, amountPaisa: sign * i.amountPaisa, source: "transfer", sourceId: id, onceKey: `transfer:${id}:${sign}`, date: i.date, description: i.note })); }
  await commit(ctx, [...out, audit(ctx, { action: "cashbook.transfer", entity: "transfer", entityId: id, label: `${i.note}, ${formatMoney(i.amountPaisa)}`, new: i })]);
}
export async function setOpening(ctx: Ctx, i: z.output<typeof openingSchema>) {
  need(ctx, "cashbook.manage");
  const a = await ctx.db.get(s.accounts, i.accountId, "Account");
  if (await ctx.db.find(s.cashbook, eq(s.cashbook.onceKey, `opening:${a.id}`))) throw new AppError("This account already has an opening balance. Record a deposit or withdrawal to correct it.", 409);
  await commit(ctx, [cash(ctx, { accountId: a.id, amountPaisa: i.amountPaisa, source: "opening", sourceId: a.id, onceKey: `opening:${a.id}`, date: i.date, description: "Opening balance" }), audit(ctx, { action: "cashbook.opening", entity: "account", entityId: a.id, label: `${a.name}, ${formatMoney(i.amountPaisa)}`, new: i })]);
}
