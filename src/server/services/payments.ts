import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { adjustmentSchema, paymentSchema } from "@/schemas";
import type { ReceiptSnapshot } from "@/lib/docs/data";
import { monthOf } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { AppError, newId } from "@/lib/utils";
import * as s from "../db/schema";
import { inList, type Stmt } from "../db/tenant-db";
import { audit, commit, need, type Ctx } from "../context";
import { balances, paidByChallan, schoolBlock } from "./challans";
import { defaultTemplate } from "./templates";
import { APPROVER_ROLES } from "@/lib/permissions";

type Payment = typeof s.payments.$inferSelect;
export async function openChallans(ctx: Ctx, studentId: string) {
  const list = await ctx.db.list(s.challans, { where: and(eq(s.challans.studentId, studentId), eq(s.challans.lifecycle, "ISSUED")), orderBy: [asc(s.challans.month), asc(s.challans.issuedAt)] }), paid = await paidByChallan(ctx, list.map((c) => c.id));
  return list.map((c) => ({ id: c.id, number: c.number!, month: c.month, dueDate: c.dueDate, netPaisa: c.netPaisa, remainingPaisa: c.netPaisa - (paid.get(c.id) ?? 0) })).filter((c) => c.remainingPaisa > 0);
}
/** The chosen challan is settled first, then older ones oldest first. What is left covers late fees and carried balances. */
export function allocate(amount: number, open: { id: string; remainingPaisa: number }[], first: string | null) {
  const out: { challanId: string; amountPaisa: number }[] = [];
  for (const c of [...open.filter((o) => o.id === first), ...open.filter((o) => o.id !== first)]) {
    const a = Math.min(amount, c.remainingPaisa);
    if (a > 0) { out.push({ challanId: c.id, amountPaisa: a }); amount -= a; }
  }
  return out;
}
/** Receipt number, payment, ledger, cashbook, allocations and audit: one batch, all or nothing. */
async function postStmts(ctx: Ctx, p: Pick<Payment, "id" | "studentId" | "challanId" | "amountPaisa" | "methodId" | "accountId" | "date" | "reference" | "recordedByName">, write: (v: { receiptNo: ReturnType<Ctx["db"]["number"]>["value"]; snapshot: ReceiptSnapshot; versionId: string }) => Stmt): Promise<Stmt[]> {
  const [who, method, tpl, open, bal] = await Promise.all([
    ctx.db.select({ name: s.students.name, admissionNo: s.students.admissionNo, sessionId: s.students.sessionId, className: s.classes.name, section: s.sections.name, father: s.guardians.name }, s.students, { join: [[s.classes, eq(s.classes.id, s.students.classId)], [s.sections, eq(s.sections.id, s.students.sectionId)], [s.studentGuardians, and(eq(s.studentGuardians.studentId, s.students.id), eq(s.studentGuardians.relation, "father"))!], [s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]], where: eq(s.students.id, p.studentId) }),
    ctx.db.get(s.paymentMethods, p.methodId, "Payment method"), defaultTemplate(ctx, "receipt"), openChallans(ctx, p.studentId), balances(ctx, [p.studentId]),
  ]);
  const st = who[0], outstanding = bal.get(p.studentId) ?? 0;
  if (p.amountPaisa > outstanding) throw new AppError(`This is more than the ${formatMoney(outstanding)} the student owes`, 409);
  const parts = allocate(p.amountPaisa, open, p.challanId), covered = open.filter((o) => parts.some((a) => a.challanId === o.id)).map((o) => o.number);
  const n = ctx.db.number("receipt", ctx.settings.numbering.receipt, p.date);
  const snapshot: ReceiptSnapshot = { school: schoolBlock(ctx), date: p.date, studentName: st.name, fatherName: st.father ?? "", admissionNo: st.admissionNo, className: [st.className, st.section].filter(Boolean).join(" "), challanNo: covered.join(", "), method: method.name, reference: p.reference ?? "", receivedBy: p.recordedByName, amountPaisa: p.amountPaisa, balancePaisa: outstanding - p.amountPaisa };
  return [
    n.take, write({ receiptNo: n.value, snapshot, versionId: tpl.version.id }),
    ctx.db.insert(s.ledger, { id: newId(), studentId: p.studentId, sessionId: st.sessionId, type: "PAYMENT", kind: "payment", amountPaisa: -p.amountPaisa, challanId: p.challanId, paymentId: p.id, onceKey: `payment:${p.id}`, month: monthOf(p.date), date: p.date, note: `Payment by ${method.name}${p.reference ? ` (${p.reference})` : ""}`, userId: ctx.user.id }),
    ctx.db.insert(s.cashbook, { id: newId(), accountId: p.accountId, amountPaisa: p.amountPaisa, source: "fee_payment", sourceId: p.id, onceKey: `payment:${p.id}`, date: p.date, description: `Fee from ${st.name}`, userId: ctx.user.id }),
    ...parts.map((a) => ctx.db.insert(s.allocations, { id: newId(), paymentId: p.id, ...a })),
  ];
}
export async function recordPayment(ctx: Ctx, i: z.output<typeof paymentSchema>) {
  need(ctx, "payments.record");
  const student = await ctx.db.get(s.students, i.studentId, "Student"), method = await ctx.db.get(s.paymentMethods, i.methodId, "Payment method");
  if (!method.active) throw new AppError("That payment method is archived");
  if (i.date > ctx.today) throw new AppError("A payment cannot be dated in the future");
  if (method.requiresReference && !i.reference) throw new AppError(`${method.name} needs a reference number`);
  if ((method.requiresProof || i.manual) && !i.proofFileId) throw new AppError(i.manual ? "Marking a challan as paid needs proof of payment" : `${method.name} needs proof of payment`);
  if (i.proofFileId && (await ctx.db.get(s.files, i.proofFileId, "Proof")).kind !== "proof") throw new AppError("Upload the proof again");
  if (i.manual && !i.challanId) throw new AppError("Choose the challan that was paid");
  if (i.challanId) { const c = await ctx.db.get(s.challans, i.challanId, "Challan"); if (c.lifecycle !== "ISSUED" || c.studentId !== student.id) throw new AppError("Payments go against an issued challan of this student"); }
  const same = method.kind === "online" ? (await ctx.db.list(s.paymentMethods)).filter((m) => m.kind !== "cash").map((m) => m.id) : [method.id]; // older bank and wallet methods count too
  if (i.reference && (await ctx.db.count(s.payments, and(inList(s.payments.methodId, same), eq(s.payments.reference, i.reference), sql`${s.payments.state} <> 'REJECTED'`)))) throw new AppError(`Reference ${i.reference} is already used for ${method.name}`, 409);
  const waiting = await ctx.db.sum(s.payments, s.payments.amountPaisa, and(eq(s.payments.studentId, student.id), eq(s.payments.state, "PENDING"))), owed = ((await balances(ctx, [student.id])).get(student.id) ?? 0) - waiting;
  if (i.amountPaisa > owed) throw new AppError(owed > 0 ? `This is more than the ${formatMoney(owed)} still owed${waiting ? ", counting payments waiting for approval" : ""}` : "This student owes nothing right now", 409);
  const large = i.amountPaisa >= ctx.settings.approvalThresholdPaisa;
  if (large) need(ctx, "payments.recordLarge");
  const id = newId(), row = { id, studentId: student.id, challanId: i.challanId, amountPaisa: i.amountPaisa, methodId: method.id, accountId: method.accountId, date: i.date, reference: i.reference, proofFileId: i.proofFileId, manual: i.manual, note: i.note, recordedBy: ctx.user.id, recordedByName: ctx.user.name };
  const log = audit(ctx, { action: large ? "payment.submit" : "payment.record", entity: "payment", entityId: id, label: `${student.name}, ${formatMoney(i.amountPaisa)}`, new: row });
  if (large) await commit(ctx, [ctx.db.insert(s.payments, { ...row, state: "PENDING" }), log]);
  else await commit(ctx, [...(await postStmts(ctx, row, (v) => ctx.db.insert(s.payments, { ...row, state: "POSTED", receiptNo: v.receiptNo, receiptSnapshot: v.snapshot, receiptTemplateVersionId: v.versionId }))), log]);
  return { id, state: large ? ("PENDING" as const) : ("POSTED" as const) };
}
export async function decidePayment(ctx: Ctx, id: string, approve: boolean, note: string | null) {
  need(ctx, "payments.approve");
  if (!APPROVER_ROLES.includes(ctx.role.key)) throw new AppError("Only an Owner or Accountant can approve payments", 403);
  const p = await ctx.db.get(s.payments, id, "Payment");
  if (p.state !== "PENDING") throw new AppError("This payment was already decided", 409);
  if (p.recordedBy === ctx.user.id) throw new AppError("The person who recorded a payment cannot approve it", 403);
  if (!approve && !note) throw new AppError("Give a reason for rejecting");
  const decided = { decidedBy: ctx.user.id, decidedByName: ctx.user.name, decidedAt: Date.now(), decisionNote: note }, where = and(eq(s.payments.id, id), eq(s.payments.state, "PENDING"))!;
  const log = audit(ctx, { action: approve ? "payment.approve" : "payment.reject", entity: "payment", entityId: id, label: formatMoney(p.amountPaisa), old: "PENDING", new: approve ? "POSTED" : "REJECTED", reason: note });
  await commit(ctx, approve ? [...(await postStmts(ctx, p, (v) => ctx.db.update(s.payments, { ...decided, state: "POSTED", receiptNo: v.receiptNo, receiptSnapshot: v.snapshot, receiptTemplateVersionId: v.versionId }, where))), log] : [ctx.db.update(s.payments, { ...decided, state: "REJECTED" }, where), log]);
}
export async function reversePayment(ctx: Ctx, id: string, why: string) {
  need(ctx, "payments.reverse");
  if (!APPROVER_ROLES.includes(ctx.role.key)) throw new AppError("Only an Owner or Accountant can reverse payments", 403);
  const p = await ctx.db.get(s.payments, id, "Payment");
  if (p.state !== "POSTED") throw new AppError("Only a posted payment can be reversed", 409);
  const parts = await ctx.db.list(s.allocations, { where: eq(s.allocations.paymentId, id) }), entry = (await ctx.db.find(s.ledger, eq(s.ledger.onceKey, `payment:${id}`)))!;
  await commit(ctx, [
    ctx.db.update(s.payments, { state: "REVERSED", decisionNote: why }, and(eq(s.payments.id, id), eq(s.payments.state, "POSTED"))!),
    ctx.db.insert(s.ledger, { id: newId(), studentId: p.studentId, sessionId: entry.sessionId, type: "REVERSAL", kind: "payment_reversal", amountPaisa: p.amountPaisa, challanId: p.challanId, paymentId: id, onceKey: `reverse:${id}`, month: monthOf(ctx.today), date: ctx.today, note: `Reversed ${p.receiptNo}: ${why}`, userId: ctx.user.id }),
    ctx.db.insert(s.cashbook, { id: newId(), accountId: p.accountId, amountPaisa: -p.amountPaisa, source: "payment_reversal", sourceId: id, onceKey: `reverse:${id}`, date: ctx.today, description: `Reversed receipt ${p.receiptNo}`, userId: ctx.user.id }),
    ...parts.map((a) => ctx.db.insert(s.allocations, { id: newId(), paymentId: id, challanId: a.challanId, amountPaisa: -a.amountPaisa })),
    audit(ctx, { action: "payment.reverse", entity: "payment", entityId: id, label: `${p.receiptNo}, ${formatMoney(p.amountPaisa)}`, old: "POSTED", new: "REVERSED", reason: why }),
  ]);
}
export async function adjustLedger(ctx: Ctx, i: z.output<typeof adjustmentSchema>) {
  need(ctx, "ledger.adjust");
  const st = await ctx.db.get(s.students, i.studentId, "Student"), id = newId(), amount = i.direction === "reduce" ? -i.amountPaisa : i.amountPaisa;
  if (amount < 0 && i.amountPaisa > ((await balances(ctx, [st.id])).get(st.id) ?? 0)) throw new AppError("This is more than the student owes");
  await commit(ctx, [
    ctx.db.insert(s.ledger, { id, studentId: st.id, sessionId: st.sessionId, type: "ADJUSTMENT", kind: "adjustment", amountPaisa: amount, onceKey: `adjust:${id}`, month: monthOf(ctx.today), date: ctx.today, note: i.reason, userId: ctx.user.id }),
    audit(ctx, { action: "ledger.adjust", entity: "student", entityId: st.id, label: `${st.name}, ${formatMoney(amount)}`, new: { amountPaisa: amount }, reason: i.reason }),
  ]);
}
