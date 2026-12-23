import { and, asc, desc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import type { admitSchema, feeChangeSchema, linkSchema, mergeSchema, studentSchema } from "@/schemas";
import { monthOf } from "@/lib/dates";
import { AppError, newId, phoneKey } from "@/lib/utils";
import { hashCnic, openCnic, sealCnic } from "../crypto";
import * as s from "../db/schema";
import { inList, type Stmt } from "../db/tenant-db";
import { audit, can, commit, need, type Ctx } from "../context";
import { activeSession } from "./config";

/** A teacher only ever sees the classes they are the class teacher of. */
export async function visibleClasses(ctx: Ctx): Promise<string[] | null> {
  if (ctx.role.key !== "teacher") return null;
  if (!ctx.staffId) return [];
  return (await ctx.db.list(s.classes, { where: eq(s.classes.teacherStaffId, ctx.staffId) })).map((c) => c.id);
}
export async function studentFor(ctx: Ctx, id: string) {
  need(ctx, "students.view");
  const st = await ctx.db.get(s.students, id, "Student"), only = await visibleClasses(ctx);
  if (only && !only.includes(st.classId)) throw new AppError("Student not found", 404);
  return st;
}
const like = (q: string) => `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
export async function searchStudents(ctx: Ctx, f: { q?: string; classId?: string; sectionId?: string; status?: string; custom?: Record<string, string>; limit?: number; offset?: number }) {
  need(ctx, "students.view");
  const w: (SQL | undefined)[] = [], only = await visibleClasses(ctx);
  if (only) w.push(inList(s.students.classId, only));
  if (f.classId) w.push(eq(s.students.classId, f.classId));
  if (f.sectionId) w.push(eq(s.students.sectionId, f.sectionId));
  if (f.status && f.status !== "all") w.push(eq(s.students.status, f.status as "active"));
  for (const [k, v] of Object.entries(f.custom ?? {})) if (v) w.push(sql`json_extract(${s.students.custom}, ${`$."${k.replace(/"/g, "")}"`}) = ${v}`);
  const q = f.q?.trim();
  if (q) {
    const p = like(q), d = q.replace(/\D/g, ""), t = ctx.db.tenantId, or_: SQL[] = [sql`${s.students.name} like ${p} escape '\\'`, sql`${s.students.admissionNo} like ${p} escape '\\'`, sql`${s.students.code} like ${p} escape '\\'`];
    const g: SQL[] = [sql`g.name like ${p} escape '\\'`];
    if (d.length >= 4 && ctx.role.key !== "teacher") g.push(sql`g.phone_digits like ${`%${phoneKey(q)}%`}`);
    if (d.length === 13) g.push(sql`g.cnic_hash = ${await hashCnic(ctx.cnicKey, t, d)}`);
    or_.push(sql`${s.students.id} in (select sg.student_id from student_guardians sg join guardians g on g.id = sg.guardian_id and g.tenant_id = ${t} where sg.tenant_id = ${t} and (${sql.join(g, sql` or `)}))`);
    w.push(or(...or_));
  }
  const where = and(...w);
  const [rows, total] = await Promise.all([
    ctx.db.select({
      id: s.students.id, code: s.students.code, admissionNo: s.students.admissionNo, name: s.students.name, status: s.students.status, photoKey: s.students.photoKey, familyId: s.students.familyId,
      classId: s.students.classId, className: s.classes.name, section: s.sections.name, fatherName: s.guardians.name, contact: s.guardians.phone,
    }, s.students, {
      join: [[s.classes, eq(s.classes.id, s.students.classId)], [s.sections, eq(s.sections.id, s.students.sectionId)], [s.studentGuardians, and(eq(s.studentGuardians.studentId, s.students.id), eq(s.studentGuardians.relation, "father"))!], [s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]],
      where, orderBy: [asc(s.classes.sortOrder), asc(s.students.name)], limit: f.limit ?? 50, offset: f.offset,
    }), ctx.db.count(s.students, where),
  ]);
  return { rows, total };
}
/** CNIC first, then phone, then name. Name alone is only a hint, and nothing is linked without a person confirming it. */
export async function matchGuardians(ctx: Ctx, q: { cnic?: string | null; phone?: string | null; name?: string | null }, excludeStudentId?: string) {
  need(ctx, "students.manage", "families.manage");
  const w: SQL[] = [], hash = q.cnic ? await hashCnic(ctx.cnicKey, ctx.db.tenantId, q.cnic.replace(/\D/g, "")) : null, ph = phoneKey(q.phone);
  if (hash) w.push(eq(s.guardians.cnicHash, hash));
  if (ph && ph.length >= 7) w.push(eq(s.guardians.phoneDigits, ph));
  if (q.name && q.name.trim().length > 3) w.push(sql`lower(${s.guardians.name}) = ${q.name.trim().toLowerCase()}`);
  if (!w.length) return [];
  const rows = await ctx.db.select({ studentId: s.students.id, code: s.students.code, name: s.students.name, className: s.classes.name, status: s.students.status, familyId: s.students.familyId, guardian: s.guardians.name, cnicHash: s.guardians.cnicHash, phone: s.guardians.phoneDigits }, s.guardians, {
    join: [[s.studentGuardians, eq(s.studentGuardians.guardianId, s.guardians.id)], [s.students, eq(s.students.id, s.studentGuardians.studentId)], [s.classes, eq(s.classes.id, s.students.classId)]], where: or(...w), limit: 60,
  });
  const rank = { cnic: 0, phone: 1, name: 2 }, out = new Map<string, { studentId: string; code: string; name: string; className: string; familyId: string | null; guardian: string; signal: "cnic" | "phone" | "name" }>();
  for (const r of rows) {
    if (!r.studentId || r.studentId === excludeStudentId) continue;
    const signal = hash && r.cnicHash === hash ? "cnic" : ph && r.phone === ph ? "phone" : "name", had = out.get(r.studentId);
    if (!had || rank[signal] < rank[had.signal]) out.set(r.studentId, { studentId: r.studentId, code: r.code!, name: r.name!, className: r.className ?? "", familyId: r.familyId, guardian: r.guardian, signal });
  }
  return [...out.values()].sort((a, b) => rank[a.signal] - rank[b.signal]).slice(0, 12);
}
type StudentInput = z.output<typeof studentSchema>;
async function checkPlacement(ctx: Ctx, i: { classId: string; sectionId: string | null }, sessionId: string, movingId?: string) {
  const c = await ctx.db.get(s.classes, i.classId, "Class");
  if (c.sessionId !== sessionId) throw new AppError("Choose a class from the active session");
  if (i.sectionId && (await ctx.db.get(s.sections, i.sectionId, "Section")).classId !== c.id) throw new AppError("That section belongs to another class");
  if (c.capacity) {
    const n = await ctx.db.count(s.students, and(eq(s.students.classId, c.id), eq(s.students.status, "active"), movingId ? ne(s.students.id, movingId) : undefined));
    if (n >= c.capacity) throw new AppError(`${c.name} is full (${c.capacity} students)`);
  }
  return c;
}
async function checkCustom(ctx: Ctx, target: "student" | "staff", values: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const f of await ctx.db.list(s.customFields, { where: and(eq(s.customFields.target, target), eq(s.customFields.active, true)) })) {
    const v = (values[f.id] ?? "").trim();
    if (!v) { if (f.required) throw new AppError(`Fill in ${f.label}`); continue; }
    if (f.type === "number" && !/^-?\d+(\.\d+)?$/.test(v)) throw new AppError(`${f.label} must be a number`);
    if (f.type === "dropdown" && !f.options?.includes(v)) throw new AppError(`Choose a listed option for ${f.label}`);
    out[f.id] = v;
  }
  return out;
}
export { checkCustom };
async function guardianStmts(ctx: Ctx, studentId: string, i: StudentInput): Promise<Stmt[]> {
  const links = await ctx.db.list(s.studentGuardians, { where: eq(s.studentGuardians.studentId, studentId) }), out: Stmt[] = [];
  const people = [["father", { ...i.father, address: i.guardianAddress }], ["mother", { ...i.mother, address: i.guardianAddress }], ["emergency", { ...i.emergency, cnic: null, address: null }]] as const;
  for (const [relation, g] of people) {
    const link = links.find((l) => l.relation === relation);
    if (!g.name && !g.phone) continue;
    const data = { name: g.name ?? "Not given", phone: g.phone, phoneDigits: phoneKey(g.phone), address: g.address };
    // A blank CNIC on edit means "unchanged": people without the CNIC permission only see it masked.
    if (link) out.push(ctx.db.update(s.guardians, { ...data, ...(g.cnic ? await sealCnic(ctx.cnicKey, ctx.db.tenantId, g.cnic) : {}) }, eq(s.guardians.id, link.guardianId)));
    else { const gid = newId(); out.push(ctx.db.insert(s.guardians, { id: gid, ...data, ...(await sealCnic(ctx.cnicKey, ctx.db.tenantId, g.cnic)) }), ctx.db.insert(s.studentGuardians, { id: newId(), studentId, guardianId: gid, relation })); }
  }
  return out;
}
const publicView = (i: StudentInput) => ({ ...i, father: { ...i.father, cnic: i.father.cnic ? "changed" : undefined }, mother: { ...i.mother, cnic: i.mother.cnic ? "changed" : undefined } });

export async function admitStudent(ctx: Ctx, i: z.output<typeof admitSchema>) {
  need(ctx, "students.manage");
  const sess = await activeSession(ctx); await checkPlacement(ctx, i, sess.id);
  await checkFees(ctx, i.items, i.discounts);
  const id = newId(), num = ctx.db.number("student", ctx.settings.numbering.student, i.admissionDate), adm = ctx.db.number("admission", ctx.settings.numbering.admission, i.admissionDate);
  const stmts: Stmt[] = [num.take, ...(i.admissionNo ? [] : [adm.take]),
    ctx.db.insert(s.students, { id, code: num.value, admissionNo: i.admissionNo ?? adm.value, name: i.name, photoKey: i.photoKey, gender: i.gender, dob: i.dob, admissionDate: i.admissionDate, address: i.address, sessionId: sess.id, classId: i.classId, sectionId: i.sectionId, classAdmissionDate: i.classAdmissionDate ?? i.admissionDate, custom: await checkCustom(ctx, "student", i.custom) }),
    ctx.db.insert(s.enrollments, { id: newId(), studentId: id, sessionId: sess.id, classId: i.classId, sectionId: i.sectionId }),
    ...(await guardianStmts(ctx, id, i)),
    ctx.db.insert(s.feeVersions, { id: newId(), studentId: id, effectiveMonth: monthOf(i.admissionDate), items: i.items, discounts: i.discounts, previous: null, reason: "Set at admission", userId: ctx.user.id, userName: ctx.user.name }),
    audit(ctx, { action: "student.admit", entity: "student", entityId: id, label: i.name, new: publicView(i) }),
  ];
  if (i.linkToStudentId) { need(ctx, "families.manage"); stmts.push(...(await linkStmts(ctx, { id, name: i.name, familyId: null }, i.linkToStudentId, i.linkReason ?? "Confirmed at admission"))); }
  await commit(ctx, stmts);
  return id;
}
export async function updateStudent(ctx: Ctx, id: string, i: StudentInput) {
  need(ctx, "students.manage");
  const old = await ctx.db.get(s.students, id, "Student");
  if (old.classId !== i.classId || old.sectionId !== i.sectionId) await checkPlacement(ctx, i, old.sessionId, id);
  await commit(ctx, [
    ctx.db.update(s.students, { name: i.name, admissionNo: i.admissionNo ?? old.admissionNo, photoKey: i.photoKey, gender: i.gender, dob: i.dob, admissionDate: i.admissionDate, address: i.address, classId: i.classId, sectionId: i.sectionId, classAdmissionDate: i.classAdmissionDate, custom: await checkCustom(ctx, "student", i.custom) }, eq(s.students.id, id)),
    ctx.db.update(s.enrollments, { classId: i.classId, sectionId: i.sectionId }, and(eq(s.enrollments.studentId, id), eq(s.enrollments.sessionId, old.sessionId))!),
    ...(await guardianStmts(ctx, id, i)),
    audit(ctx, { action: "student.update", entity: "student", entityId: id, label: i.name, old, new: publicView(i) }),
  ]);
}
export async function setStudentStatus(ctx: Ctx, id: string, status: "active" | "inactive", why: string) {
  need(ctx, "students.manage");
  const st = await ctx.db.get(s.students, id, "Student");
  if (st.status === status) return;
  if (status === "active") await checkPlacement(ctx, st, (await activeSession(ctx)).id, id);
  await commit(ctx, [
    ctx.db.update(s.students, { status }, eq(s.students.id, id)),
    ctx.db.update(s.enrollments, { outcome: status === "active" ? "current" : "withdrawn" }, and(eq(s.enrollments.studentId, id), eq(s.enrollments.sessionId, st.sessionId))!),
    audit(ctx, { action: status === "active" ? "student.readmit" : "student.withdraw", entity: "student", entityId: id, label: st.name, old: st.status, new: status, reason: why }),
  ]);
}
/** Move one student to another class inside the current session. Whole-school promotion is the session rollover. */
export async function promoteStudent(ctx: Ctx, id: string, to: { classId: string; sectionId: string | null }, why: string) {
  need(ctx, "students.manage");
  const st = await ctx.db.get(s.students, id, "Student"), c = await checkPlacement(ctx, to, st.sessionId, id), was = await ctx.db.get(s.classes, st.classId);
  await commit(ctx, [
    ctx.db.update(s.students, { ...to, classAdmissionDate: ctx.today }, eq(s.students.id, id)),
    ctx.db.update(s.enrollments, to, and(eq(s.enrollments.studentId, id), eq(s.enrollments.sessionId, st.sessionId))!),
    audit(ctx, { action: "student.promote", entity: "student", entityId: id, label: st.name, old: was.name, new: c.name, reason: why }),
  ]);
}
export async function guardiansOf(ctx: Ctx, studentId: string) {
  need(ctx, "students.view");
  const rows = await ctx.db.select({ relation: s.studentGuardians.relation, name: s.guardians.name, phone: s.guardians.phone, address: s.guardians.address, cnicEnc: s.guardians.cnicEnc, cnicLast: s.guardians.cnicLast }, s.studentGuardians, { join: [[s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]], where: eq(s.studentGuardians.studentId, studentId) });
  return Promise.all(rows.map(async ({ cnicEnc, cnicLast, ...r }) => ({ ...r, cnic: !cnicEnc ? null : can(ctx, "cnic.view") ? await openCnic(ctx.cnicKey, ctx.db.tenantId, cnicEnc) : `•••••-•••${cnicLast!.slice(0, 3)}-${cnicLast!.slice(3)}` })));
}

/* ---------- families ---------- */
async function linkStmts(ctx: Ctx, st: { id: string; name: string; familyId: string | null }, targetId: string, why: string): Promise<Stmt[]> {
  const target = await ctx.db.find(s.students, or(eq(s.students.id, targetId), sql`upper(${s.students.code}) = ${targetId.toUpperCase()}`));
  if (!target) throw new AppError(`No student has the ID ${targetId}`);
  if (target.id === st.id) throw new AppError("Choose a different student");
  if (target.familyId && target.familyId === st.familyId) throw new AppError("They are already in the same family");
  const out: Stmt[] = []; let fid = target.familyId;
  const log = (studentId: string, action: "link" | "move", from: string | null) => ctx.db.insert(s.familyLinkHistory, { id: newId(), studentId, action, fromFamilyId: from, toFamilyId: fid, reason: why, userId: ctx.user.id });
  if (!fid) {
    fid = newId();
    const n = ctx.db.number("family", "FAM-{NNNN}", ctx.today), g = (await ctx.db.select({ name: s.guardians.name }, s.studentGuardians, { join: [[s.guardians, eq(s.guardians.id, s.studentGuardians.guardianId)]], where: and(eq(s.studentGuardians.studentId, target.id), eq(s.studentGuardians.relation, "father")) }))[0];
    out.push(n.take, ctx.db.insert(s.families, { id: fid, code: n.value, name: g?.name ?? target.name }), ctx.db.update(s.students, { familyId: fid }, eq(s.students.id, target.id)), log(target.id, "link", null));
  }
  out.push(ctx.db.update(s.students, { familyId: fid }, eq(s.students.id, st.id)), log(st.id, st.familyId ? "move" : "link", st.familyId),
    audit(ctx, { action: st.familyId ? "family.move" : "family.link", entity: "student", entityId: st.id, label: `${st.name} with ${target.name}`, old: st.familyId, new: fid, reason: why }));
  return out;
}
export async function linkFamily(ctx: Ctx, i: z.output<typeof linkSchema>) {
  need(ctx, "families.manage");
  await commit(ctx, await linkStmts(ctx, await ctx.db.get(s.students, i.studentId, "Student"), i.target, i.reason));
}
export async function unlinkFamily(ctx: Ctx, studentId: string, why: string) {
  need(ctx, "families.manage");
  const st = await ctx.db.get(s.students, studentId, "Student");
  if (!st.familyId) throw new AppError("This student is not in a family");
  await commit(ctx, [
    ctx.db.update(s.students, { familyId: null }, eq(s.students.id, studentId)),
    ctx.db.insert(s.familyLinkHistory, { id: newId(), studentId, action: "unlink", fromFamilyId: st.familyId, toFamilyId: null, reason: why, userId: ctx.user.id }),
    audit(ctx, { action: "family.unlink", entity: "student", entityId: studentId, label: st.name, old: st.familyId, new: null, reason: why }),
  ]);
}
export async function mergeFamilies(ctx: Ctx, i: z.output<typeof mergeSchema>) {
  need(ctx, "families.manage");
  if (i.fromFamilyId === i.intoFamilyId) throw new AppError("Choose two different families");
  const from = await ctx.db.get(s.families, i.fromFamilyId, "Family"), into = await ctx.db.get(s.families, i.intoFamilyId, "Family"), kids = await ctx.db.list(s.students, { where: eq(s.students.familyId, from.id) });
  await commit(ctx, [
    ctx.db.update(s.students, { familyId: into.id }, eq(s.students.familyId, from.id)),
    ...kids.map((k) => ctx.db.insert(s.familyLinkHistory, { id: newId(), studentId: k.id, action: "merge", fromFamilyId: from.id, toFamilyId: into.id, reason: i.reason, userId: ctx.user.id })),
    audit(ctx, { action: "family.merge", entity: "family", entityId: into.id, label: `${from.code} into ${into.code}`, old: from.id, new: into.id, reason: i.reason }),
  ]);
}

/* ---------- fee settings ---------- */
async function checkFees(ctx: Ctx, items: s.FeeItem[], discounts: s.StudentDiscount[]) {
  const [cs, ds] = await Promise.all([ctx.db.list(s.feeComponents), ctx.db.list(s.discountTypes)]);
  if (items.some((i) => !cs.some((c) => c.id === i.componentId))) throw new AppError("Unknown fee component");
  if (new Set(items.map((i) => i.componentId)).size !== items.length) throw new AppError("A fee component appears twice");
  for (const d of discounts) {
    const t = ds.find((x) => x.id === d.discountTypeId);
    if (!t) throw new AppError("Unknown discount type");
    if (t.kind === "sibling") throw new AppError("Sibling discounts apply automatically from the family");
    if (t.requiresReason && !d.reason) throw new AppError(`Give a reason for ${t.name}`);
    if (t.unit === "bps" && (d.value ?? 0) > 10000) throw new AppError(`${t.name} cannot pass 100%`);
  }
}
export async function changeFees(ctx: Ctx, i: z.output<typeof feeChangeSchema>) {
  need(ctx, "fees.manage");
  const st = await ctx.db.get(s.students, i.studentId, "Student");
  if (i.effectiveMonth < monthOf(ctx.today)) throw new AppError("A fee change applies from this month or later. Past months keep the fee they had.");
  await checkFees(ctx, i.items, i.discounts);
  const [prev] = await ctx.db.list(s.feeVersions, { where: and(eq(s.feeVersions.studentId, st.id), sql`${s.feeVersions.effectiveMonth} <= ${i.effectiveMonth}`), orderBy: [desc(s.feeVersions.effectiveMonth), desc(s.feeVersions.createdAt)], limit: 1 });
  const previous = prev ? { items: prev.items, discounts: prev.discounts } : null;
  await commit(ctx, [
    ctx.db.insert(s.feeVersions, { id: newId(), studentId: st.id, effectiveMonth: i.effectiveMonth, items: i.items, discounts: i.discounts, previous, reason: i.reason, userId: ctx.user.id, userName: ctx.user.name }),
    audit(ctx, { action: "fee.change", entity: "student", entityId: st.id, label: st.name, old: previous, new: { items: i.items, discounts: i.discounts, effectiveMonth: i.effectiveMonth }, reason: i.reason }),
  ]);
}
/** Position of each active child within its family, oldest admission first. Children alone in a family have none. */
export async function childOrders(ctx: Ctx, familyIds: string[]): Promise<Map<string, number>> {
  const kids = familyIds.length ? await ctx.db.list(s.students, { where: and(inList(s.students.familyId, familyIds), inArray(s.students.status, ["active"])), orderBy: [asc(s.students.admissionDate), asc(s.students.createdAt), asc(s.students.code)] }) : [];
  const out = new Map<string, number>();
  for (const f of familyIds) { const k = kids.filter((x) => x.familyId === f); if (k.length > 1) k.forEach((x, n) => out.set(x.id, n + 1)); }
  return out;
}
