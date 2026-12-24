import "server-only";
import { and, asc, desc, eq, ne, or, sql } from "drizzle-orm";
import { monthOf } from "@/lib/dates";
import { challanStatus, versionFor } from "@/lib/fees";
import type { Params } from "@/lib/filters";
import { can, need, type Ctx } from "./context";
import * as s from "./db/schema";
import { inList } from "./db/tenant-db";
import { balances, buildSnapshots, currentSnapshot, paymentBlock, chargesFor, lateFeeCandidates, paidByChallan } from "./services/challans";
import { payTotals, salaryPaid, staffCnic, withoutSlip } from "./services/staff";
import { studentFor } from "./services/students";

/* Reads for the pages. Pages import from here and never see a table. Each one checks the role first. */
const like = (q: string) => `%${q.trim().replace(/[%_\\]/g, (c) => "\\" + c)}%`;

/* ---------- students ---------- */
export async function studentHeader(c: Ctx, id: string) {
  const st = await studentFor(c, id), fin = can(c, "fees.view");
  const [cls, sec, sess, bal, charges] = await Promise.all([c.db.get(s.classes, st.classId), st.sectionId ? c.db.find(s.sections, eq(s.sections.id, st.sectionId)) : null, c.db.get(s.academicSessions, st.sessionId), can(c, "payments.view") ? balances(c, [id]) : null, fin ? chargesFor(c, [st], monthOf(c.today)) : null]);
  const x = charges?.get(id);
  return { st, place: [cls.name, sec?.name].filter(Boolean).join(" "), session: sess.name, owed: bal?.get(id) ?? 0, fee: x ? { netPaisa: x.lines.reduce((a, l) => a + l.amountPaisa, 0) - x.discountPaisa, discountPaisa: x.discountPaisa } : null };
}
export async function studentFees(c: Ctx, id: string) {
  need(c, "fees.view");
  const [versions, comps, types] = await Promise.all([c.db.list(s.feeVersions, { where: eq(s.feeVersions.studentId, id), orderBy: [desc(s.feeVersions.effectiveMonth), desc(s.feeVersions.createdAt)] }), c.db.list(s.feeComponents), c.db.list(s.discountTypes)]);
  return { versions, comps, types, now: versionFor(versions, monthOf(c.today)) };
}
export async function studentChallans(c: Ctx, id: string) {
  need(c, "fees.view");
  const list = await c.db.list(s.challans, { where: eq(s.challans.studentId, id), orderBy: [desc(s.challans.month), desc(s.challans.createdAt)] }), paid = await paidByChallan(c, list.map((x) => x.id));
  return list.map((x) => ({ id: x.id, href: `/challans/${x.id}`, month: x.month, number: x.number, due: x.dueDate, net: x.netPaisa, paid: paid.get(x.id) ?? 0, status: challanStatus(x, paid.get(x.id) ?? 0, c.today) }));
}
export async function studentPayments(c: Ctx, id: string) {
  need(c, "payments.view");
  return (await c.db.select({ id: s.payments.id, date: s.payments.date, receiptNo: s.payments.receiptNo, method: s.paymentMethods.name, reference: s.payments.reference, amount: s.payments.amountPaisa, state: s.payments.state }, s.payments, { join: [[s.paymentMethods, eq(s.paymentMethods.id, s.payments.methodId)]], where: eq(s.payments.studentId, id), orderBy: [desc(s.payments.date), desc(s.payments.createdAt)] })).map((p) => ({ ...p, href: `/payments/${p.id}` }));
}
export async function studentLedger(c: Ctx, id: string) { need(c, "payments.view"); return c.db.list(s.ledger, { where: eq(s.ledger.studentId, id), orderBy: [asc(s.ledger.createdAt)] }); }
export async function studentFamily(c: Ctx, id: string, familyId: string | null) {
  need(c, "families.manage", "fees.view");
  const [fam, kids, history] = await Promise.all([familyId ? c.db.get(s.families, familyId) : null, familyId ? c.db.select({ id: s.students.id, name: s.students.name, code: s.students.code, status: s.students.status, className: s.classes.name }, s.students, { join: [[s.classes, eq(s.classes.id, s.students.classId)]], where: eq(s.students.familyId, familyId), orderBy: [asc(s.students.admissionDate)] }) : [], c.db.list(s.familyLinkHistory, { where: eq(s.familyLinkHistory.studentId, id), orderBy: desc(s.familyLinkHistory.createdAt) })]);
  return { fam, kids, history };
}
export async function studentActivity(c: Ctx, id: string) {
  need(c, "audit.view"); const t = c.db.tenantId;
  return c.db.list(s.auditLog, { where: or(eq(s.auditLog.entityId, id), sql`${s.auditLog.entityId} in (select id from challans where tenant_id = ${t} and student_id = ${id})`, sql`${s.auditLog.entityId} in (select id from payments where tenant_id = ${t} and student_id = ${id})`), orderBy: desc(s.auditLog.createdAt), limit: 100 });
}
export async function studentBrief(c: Ctx, id: string) {
  need(c, "students.view"); await studentFor(c, id);
  return (await c.db.select({ id: s.students.id, name: s.students.name, code: s.students.code, className: s.classes.name }, s.students, { join: [[s.classes, eq(s.classes.id, s.students.classId)]], where: eq(s.students.id, id) }))[0];
}
/* ---------- families ---------- */
export async function familyList(c: Ctx) {
  need(c, "families.manage", "fees.view"); const t = c.db.tenantId;
  return (await c.db.select({ id: s.families.id, name: s.families.name, code: s.families.code, names: sql<string>`group_concat(${s.students.name}, ', ')`, owes: sql<number>`coalesce((select sum(l.amount_paisa) from ledger_entries l join students x on x.id = l.student_id and x.tenant_id = ${t} where l.tenant_id = ${t} and x.family_id = families.id), 0)` }, s.families, { join: [[s.students, eq(s.students.familyId, s.families.id)]], groupBy: [s.families.id], having: sql`count(${s.students.id}) > 0`, orderBy: [asc(s.families.name)] })).map((r) => ({ ...r, owes: can(c, "payments.view") ? r.owes : 0, href: `/families/${r.id}` }));
}
export async function familyProfile(c: Ctx, id: string) {
  need(c, "families.manage", "fees.view");
  const fam = await c.db.get(s.families, id, "Family"), kids = await c.db.list(s.students, { where: eq(s.students.familyId, id), orderBy: asc(s.students.admissionDate) }), ids = kids.map((k) => k.id), pays = can(c, "payments.view");
  const [bal, charges, classes, payments, others] = await Promise.all([balances(c, ids), chargesFor(c, kids, monthOf(c.today)), c.db.list(s.classes, { where: inList(s.classes.id, kids.map((k) => k.classId)) }), pays ? c.db.select({ id: s.payments.id, date: s.payments.date, name: s.students.name, receiptNo: s.payments.receiptNo, amount: s.payments.amountPaisa, state: s.payments.state }, s.payments, { join: [[s.students, eq(s.students.id, s.payments.studentId)]], where: inList(s.payments.studentId, ids), orderBy: [desc(s.payments.date)], limit: 50 }) : [], can(c, "families.manage") ? c.db.list(s.families, { where: ne(s.families.id, id), orderBy: asc(s.families.name) }) : []]);
  return { fam, payments: payments.map((p) => ({ ...p, href: `/payments/${p.id}` })), others: others.map((f) => ({ value: f.id, label: `${f.name}, ${f.code}` })), kids: kids.map((k) => ({ id: k.id, href: `/students/${k.id}`, name: k.name, code: k.code, status: k.status, className: classes.find((x) => x.id === k.classId)?.name, fee: charges.get(k.id)!.netPaisa, off: charges.get(k.id)!.discountPaisa, owes: pays ? bal.get(k.id) ?? 0 : 0 })) };
}
/* ---------- challans ---------- */
export async function challanList(c: Ctx, month: string, q: Params) {
  need(c, "fees.view");
  const [rows, late] = await Promise.all([
    c.db.select({ id: s.challans.id, number: s.challans.number, lifecycle: s.challans.lifecycle, netPaisa: s.challans.netPaisa, dueDate: s.challans.dueDate, name: s.students.name, code: s.students.code, className: s.classes.name, section: s.sections.name }, s.challans, { join: [[s.students, eq(s.students.id, s.challans.studentId)], [s.classes, eq(s.classes.id, s.challans.classId)], [s.sections, eq(s.sections.id, s.challans.sectionId)]], where: and(eq(s.challans.month, month), q.class ? eq(s.challans.classId, q.class) : undefined, q.q ? sql`(${s.students.name} like ${like(q.q)} escape '\\' or ${s.challans.number} like ${like(q.q)} escape '\\')` : undefined), orderBy: [asc(s.classes.sortOrder), asc(s.students.name), desc(s.challans.createdAt)], limit: 3000 }),
    can(c, "ledger.adjust") && c.settings.lateFee.enabled ? lateFeeCandidates(c) : [],
  ]);
  const paid = await paidByChallan(c, rows.map((r) => r.id));
  return { late: { count: late.length, paisa: late.reduce((a, b) => a + b.feePaisa, 0) }, rows: rows.map((r) => ({ ...r, place: [r.className, r.section].filter(Boolean).join(" "), paid: paid.get(r.id) ?? 0, status: challanStatus(r, paid.get(r.id) ?? 0, c.today), href: `/challans/${r.id}` })) };
}
export async function challanDetail(c: Ctx, id: string) {
  need(c, "fees.view");
  const ch = await c.db.get(s.challans, id, "Challan"), draft = ch.lifecycle === "DRAFT";
  const [st, paid, parts, tpls, version, next] = await Promise.all([c.db.get(s.students, ch.studentId), paidByChallan(c, [id]), c.db.list(s.allocations, { where: eq(s.allocations.challanId, id) }), draft ? c.db.list(s.templates, { where: and(eq(s.templates.type, "challan"), eq(s.templates.archived, false)) }) : [], ch.templateVersionId ? c.db.get(s.templateVersions, ch.templateVersionId) : null, c.db.find(s.challans, eq(s.challans.replacesId, id))]);
  const pays = parts.length && can(c, "payments.view") ? await c.db.list(s.payments, { where: inList(s.payments.id, [...new Set(parts.map((p) => p.paymentId))]), orderBy: desc(s.payments.createdAt) }) : [], got = paid.get(id) ?? 0;
  const lateFee = ch.lifecycle === "ISSUED" && !!(await c.db.count(s.ledger, eq(s.ledger.onceKey, `late:${id}`)));
  return { ch, st, got, next, lateFee, version: version?.version ?? null, status: challanStatus(ch, got, c.today), templates: tpls.map((t) => ({ value: t.id, label: t.name })), payments: pays.map((p) => ({ id: p.id, date: p.date, receiptNo: p.receiptNo, state: p.state, amountPaisa: parts.filter((x) => x.paymentId === p.id && x.amountPaisa > 0).reduce((a, b) => a + b.amountPaisa, 0) })) };
}
/* ---------- payments ---------- */
export async function paymentList(c: Ctx, q: Params, from: string, to: string) {
  need(c, "payments.view");
  const read = async (where: ReturnType<typeof and>) => (await c.db.select({ id: s.payments.id, date: s.payments.date, name: s.students.name, receiptNo: s.payments.receiptNo, method: s.paymentMethods.name, reference: s.payments.reference, by: s.payments.recordedByName, amount: s.payments.amountPaisa, state: s.payments.state }, s.payments, { join: [[s.students, eq(s.students.id, s.payments.studentId)], [s.paymentMethods, eq(s.paymentMethods.id, s.payments.methodId)]], where, orderBy: [desc(s.payments.date), desc(s.payments.createdAt)], limit: 1000 })).map((p) => ({ ...p, href: `/payments/${p.id}` }));
  const [pending, rows, methods] = await Promise.all([read(eq(s.payments.state, "PENDING")), read(and(sql`${s.payments.date} between ${from} and ${to}`, q.state ? eq(s.payments.state, q.state as "POSTED") : sql`${s.payments.state} <> 'PENDING'`, q.method ? eq(s.payments.methodId, q.method) : undefined, q.q ? sql`(${s.students.name} like ${like(q.q)} escape '\\' or ${s.payments.receiptNo} like ${like(q.q)} escape '\\' or ${s.payments.reference} like ${like(q.q)} escape '\\')` : undefined)), c.db.list(s.paymentMethods)]);
  return { pending, rows, methods: methods.map((m) => ({ value: m.id, label: m.name })) };
}
export async function paymentDetail(c: Ctx, id: string) {
  need(c, "payments.view");
  const p = await c.db.get(s.payments, id, "Payment"), [st, method, ch, proof] = await Promise.all([c.db.get(s.students, p.studentId), c.db.get(s.paymentMethods, p.methodId), p.challanId ? c.db.get(s.challans, p.challanId) : null, p.proofFileId ? c.db.find(s.files, eq(s.files.id, p.proofFileId)) : null]);
  const twin = proof ? (await c.db.select({ id: s.payments.id, receipt: s.payments.receiptNo }, s.files, { join: [[s.payments, eq(s.payments.proofFileId, s.files.id)]], where: eq(s.files.hash, proof.hash) })).find((x) => x.id && x.id !== id) ?? null : null;
  return { p, st, method, ch, proof, twin };
}
/* ---------- staff ---------- */
export async function staffList(c: Ctx) {
  need(c, "staff.view");
  return (await c.db.select({ id: s.staff.id, name: s.staff.name, code: s.staff.code, photoKey: s.staff.photoKey, phone: s.staff.phone, designationId: s.staff.designationId, designation: s.designations.name, salaryPaisa: s.staff.salaryPaisa, payItems: s.staff.payItems, status: s.staff.status, joined: s.staff.joiningDate }, s.staff, { join: [[s.designations, eq(s.designations.id, s.staff.designationId)]], orderBy: [asc(s.staff.name)] })).map(({ payItems, salaryPaisa, ...r }) => { const t = payTotals(payItems); return { ...r, salary: salaryPaisa + t.allowancesPaisa - t.deductionsPaisa, href: `/staff/${r.id}` }; });
}
export async function staffOptions(c: Ctx) {
  need(c, "staff.view", "settings.manage", "roles.manage");
  const [d, m, f] = await Promise.all([c.db.list(s.designations, { where: eq(s.designations.active, true), orderBy: asc(s.designations.sortOrder) }), c.db.list(s.paymentMethods, { where: eq(s.paymentMethods.active, true), orderBy: asc(s.paymentMethods.sortOrder) }), c.db.list(s.customFields, { where: and(eq(s.customFields.target, "staff"), eq(s.customFields.active, true)), orderBy: asc(s.customFields.sortOrder) })]);
  return { designations: d.map((x) => ({ value: x.id, label: x.name })), methods: m.map((x) => ({ value: x.id, label: x.name })), fields: f };
}
export async function salaryMonth(c: Ctx, month: string) {
  need(c, "staff.view");
  const rows = await c.db.select({ id: s.salaryRecords.id, staffId: s.staff.id, name: s.staff.name, code: s.staff.code, photoKey: s.staff.photoKey, designation: s.salaryRecords.designation, methodId: s.staff.methodId, basicPaisa: s.salaryRecords.basicPaisa, allowancesPaisa: s.salaryRecords.allowancesPaisa, bonusPaisa: s.salaryRecords.bonusPaisa, deductionsPaisa: s.salaryRecords.deductionsPaisa, advancesPaisa: s.salaryRecords.advancesPaisa, note: s.salaryRecords.note, net: s.salaryRecords.netPaisa }, s.salaryRecords, { join: [[s.staff, eq(s.staff.id, s.salaryRecords.staffId)]], where: eq(s.salaryRecords.month, month), orderBy: [asc(s.staff.name)] });
  const paid = await salaryPaid(c, rows.map((r) => r.id)), missing = month > monthOf(c.today) ? 0 : await c.db.count(s.staff, withoutSlip(c, month));
  return { missing, rows: rows.map((r) => ({ ...r, paid: paid.get(r.id) ?? 0, pending: r.net - (paid.get(r.id) ?? 0), status: (paid.get(r.id) ?? 0) >= r.net ? "PAID" : paid.get(r.id) ? "PARTIAL" : "UNPAID" })) };
}
export async function staffDetail(c: Ctx, id: string) {
  need(c, "staff.view");
  const m = await c.db.get(s.staff, id, "Staff member"), [history, records, payments, des, method, classes, cnic] = await Promise.all([c.db.list(s.salaryHistory, { where: eq(s.salaryHistory.staffId, id), orderBy: [desc(s.salaryHistory.effectiveMonth), desc(s.salaryHistory.createdAt)] }), c.db.list(s.salaryRecords, { where: eq(s.salaryRecords.staffId, id), orderBy: desc(s.salaryRecords.month) }), c.db.list(s.salaryPayments, { where: eq(s.salaryPayments.staffId, id), orderBy: [desc(s.salaryPayments.date), desc(s.salaryPayments.createdAt)] }), m.designationId ? c.db.find(s.designations, eq(s.designations.id, m.designationId)) : null, m.methodId ? c.db.find(s.paymentMethods, eq(s.paymentMethods.id, m.methodId)) : null, c.db.list(s.classes, { where: and(eq(s.classes.teacherStaffId, id), eq(s.classes.active, true)) }), staffCnic(c, m)]);
  const paid = await salaryPaid(c, records.map((r) => r.id));
  return { m, history, payments, designation: des?.name ?? null, method: method?.name ?? null, classes: classes.map((x) => x.name), cnic, records: records.map((r) => ({ ...r, paid: paid.get(r.id) ?? 0, pending: r.netPaisa - (paid.get(r.id) ?? 0) })) };
}
export async function slipDetail(c: Ctx, id: string) {
  need(c, "staff.view");
  const r = await c.db.get(s.salaryRecords, id, "Salary slip"), [m, payments] = await Promise.all([c.db.get(s.staff, r.staffId, "Staff member"), c.db.list(s.salaryPayments, { where: eq(s.salaryPayments.recordId, id), orderBy: [desc(s.salaryPayments.date), desc(s.salaryPayments.createdAt)] })]);
  const paid = payments.reduce((a, p) => a + (p.reversedAt ? 0 : p.amountPaisa), 0);
  return { r, m, payments, paid, pending: r.netPaisa - paid, status: paid >= r.netPaisa ? "PAID" : paid ? "PARTIAL" : "UNPAID" };
}
/* ---------- expenses and accounts ---------- */
export async function expenseList(c: Ctx, from: string, to: string, category?: string, q?: string) {
  need(c, "expenses.manage", "reports.view");
  return c.db.select({ id: s.expenses.id, date: s.expenses.date, title: s.expenses.title, category: s.expenseCategories.name, method: s.paymentMethods.name, by: s.expenses.recordedByName, amount: s.expenses.amountPaisa, description: s.expenses.description, reversedAt: s.expenses.reversedAt, why: s.expenses.reversalReason, receipt: s.files.key }, s.expenses, { join: [[s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId)], [s.paymentMethods, eq(s.paymentMethods.id, s.expenses.methodId)], [s.files, eq(s.files.id, s.expenses.receiptFileId)]], where: and(sql`${s.expenses.date} between ${from} and ${to}`, category ? eq(s.expenses.categoryId, category) : undefined, q ? sql`(${s.expenses.title} like ${like(q)} escape '\\' or ${s.expenses.description} like ${like(q)} escape '\\' or ${s.expenses.recordedByName} like ${like(q)} escape '\\')` : undefined), orderBy: [desc(s.expenses.date), desc(s.expenses.createdAt)], limit: 1000 });
}
/** Category by month for one calendar year, from the cashbook, so reversals count in the month they were made. */
export async function expenseYear(c: Ctx, year: string) {
  need(c, "expenses.manage", "reports.view");
  const rows = await c.db.select({ name: s.expenseCategories.name, month: sql<string>`substr(${s.cashbook.date}, 1, 7)`, v: sql<number>`-sum(${s.cashbook.amountPaisa})` }, s.cashbook, { join: [[s.expenses, eq(s.expenses.id, s.cashbook.sourceId)], [s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId)]], where: and(sql`${s.cashbook.source} in ('expense','expense_reversal')`, sql`${s.cashbook.date} between ${`${year}-01-01`} and ${`${year}-12-31`}`), groupBy: [s.expenseCategories.id, sql`substr(${s.cashbook.date}, 1, 7)`] });
  const cats = new Map<string, number[]>(); for (const r of rows) { const k = r.name ?? "Other", a = cats.get(k) ?? Array(12).fill(0); a[Number(r.month.slice(5)) - 1] += r.v; cats.set(k, a); }
  const list = [...cats].map(([name, months]) => ({ name, months, total: months.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
  return { list, months: Array.from({ length: 12 }, (_, i) => list.reduce((a, x) => a + x.months[i], 0)), total: list.reduce((a, x) => a + x.total, 0) };
}
export async function moneyOptions(c: Ctx) {
  const [cat, met, acc, opened] = await Promise.all([c.db.list(s.expenseCategories, { where: eq(s.expenseCategories.active, true), orderBy: asc(s.expenseCategories.sortOrder) }), c.db.list(s.paymentMethods, { where: eq(s.paymentMethods.active, true), orderBy: asc(s.paymentMethods.sortOrder) }), c.db.list(s.accounts, { where: eq(s.accounts.active, true), orderBy: asc(s.accounts.sortOrder) }), c.db.list(s.cashbook, { where: eq(s.cashbook.source, "opening") })]), o = (x: { id: string; name: string }[]) => x.map((y) => ({ value: y.id, label: y.name }));
  return { categories: o(cat), methods: o(met), accounts: o(acc), unopened: o(acc.filter((a) => !opened.some((e) => e.accountId === a.id))) };
}
/* ---------- settings ---------- */
export async function settingsLists(c: Ctx) {
  need(c, "settings.manage", "roles.manage");
  const [sessions, classes, sections, components, packages, discounts, categories, designations, accounts, methods, fields, staff, roles, counts] = await Promise.all([
    c.db.list(s.academicSessions, { orderBy: desc(s.academicSessions.startsOn) }), c.db.list(s.classes, { orderBy: [asc(s.classes.sortOrder)] }), c.db.list(s.sections, { where: eq(s.sections.active, true), orderBy: asc(s.sections.name) }), c.db.list(s.feeComponents, { orderBy: asc(s.feeComponents.sortOrder) }), c.db.list(s.feePackages, { orderBy: asc(s.feePackages.createdAt) }), c.db.list(s.discountTypes, { orderBy: asc(s.discountTypes.createdAt) }), c.db.list(s.expenseCategories, { orderBy: asc(s.expenseCategories.sortOrder) }), c.db.list(s.designations, { orderBy: asc(s.designations.sortOrder) }), c.db.list(s.accounts, { orderBy: asc(s.accounts.sortOrder) }), c.db.list(s.paymentMethods, { orderBy: asc(s.paymentMethods.sortOrder) }), c.db.list(s.customFields, { orderBy: asc(s.customFields.sortOrder) }), c.db.list(s.staff, { where: ne(s.staff.status, "left"), orderBy: asc(s.staff.name) }), c.db.list(s.roles, { orderBy: asc(s.roles.createdAt) }),
    c.db.select({ classId: s.students.classId, n: sql<number>`count(*)` }, s.students, { where: eq(s.students.status, "active"), groupBy: [s.students.classId] }),
  ]);
  return { sessions, components, packages, discounts, categories, designations, accounts, methods, fields, roles, staff: staff.map((x) => ({ value: x.id, label: x.name })), classes: classes.map((k) => ({ ...k, sectionNames: sections.filter((x) => x.classId === k.id).map((x) => x.name), students: counts.find((x) => x.classId === k.id)?.n ?? 0 })) };
}
/* ---------- templates ---------- */
export async function templateList(c: Ctx) {
  need(c, "templates.edit");
  const [list, vs] = await Promise.all([c.db.list(s.templates, { orderBy: [asc(s.templates.createdAt)] }), c.db.select({ id: s.templateVersions.templateId, v: sql<number>`max(${s.templateVersions.version})`, at: sql<number>`max(${s.templateVersions.createdAt})` }, s.templateVersions, { groupBy: [s.templateVersions.templateId] })]);
  return list.map((t) => ({ id: t.id, type: t.type, name: t.name, isDefault: t.isDefault, archived: t.archived, version: vs.find((x) => x.id === t.id)?.v ?? 1, at: vs.find((x) => x.id === t.id)?.at ?? t.createdAt }));
}
/** The latest version, plus a real challan to preview against when the school has one. */
export async function templateDetail(c: Ctx, id: string) {
  need(c, "templates.edit");
  const t = await c.db.get(s.templates, id, "Template"), versions = await c.db.list(s.templateVersions, { where: eq(s.templateVersions.templateId, id), orderBy: desc(s.templateVersions.version), limit: 20 });
  const [ch] = t.type === "challan" && can(c, "fees.view") ? await c.db.list(s.challans, { where: ne(s.challans.lifecycle, "VOID"), orderBy: [asc(sql`case when lifecycle = 'DRAFT' then 0 else 1 end`), desc(s.challans.createdAt)], limit: 1 }) : [];
  const snap = ch ? (ch.snapshot && currentSnapshot(c, ch, ch.snapshot)) ?? (await buildSnapshots(c, [ch])).get(ch.id)! : null;
  return { t, versions: versions.map((v) => ({ version: v.version, at: v.createdAt, config: v.config })), real: snap ? { label: `${snap.student.name}${ch.number ? `, ${ch.number}` : ", draft"}`, number: ch.number ?? "Draft", snapshot: { ...snap, payment: await paymentBlock(c) } } : null };
}
/* ---------- audit ---------- */
export async function auditList(c: Ctx, q: Params, limit: number, offset: number) {
  need(c, "audit.view");
  const where = and(q.entity ? eq(s.auditLog.entity, q.entity) : undefined, q.q ? sql`(${s.auditLog.label} like ${like(q.q)} escape '\\' or ${s.auditLog.userName} like ${like(q.q)} escape '\\' or ${s.auditLog.reason} like ${like(q.q)} escape '\\')` : undefined, q.from ? sql`${s.auditLog.createdAt} >= ${Date.parse(q.from + "T00:00:00Z") - 14 * 3600e3}` : undefined);
  const [rows, total, kinds] = await Promise.all([c.db.list(s.auditLog, { where, orderBy: desc(s.auditLog.createdAt), limit, offset }), c.db.count(s.auditLog, where), c.db.select({ k: s.auditLog.entity }, s.auditLog, { groupBy: [s.auditLog.entity] })]);
  return { rows, total, kinds: kinds.map((x) => x.k) };
}
