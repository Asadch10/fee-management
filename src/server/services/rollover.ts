import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";
import type { rolloverSchema } from "@/schemas";
import { monthOf } from "@/lib/dates";
import { AppError, newId } from "@/lib/utils";
import * as s from "../db/schema";
import type { Stmt } from "../db/tenant-db";
import { audit, commit, need, type Ctx } from "../context";
import { activeSession } from "./config";
import { balances } from "./challans";

/** Closes the active session and opens the next one in a single batch: classes are copied, students move by the mapping,
 *  and each balance leaves the old session and enters the new one as a pair of CARRY_FORWARD entries that sum to zero. */
export async function rollover(ctx: Ctx, i: z.output<typeof rolloverSchema>) {
  need(ctx, "settings.manage");
  const old = await activeSession(ctx);
  if (i.startsOn <= old.startsOn) throw new AppError("The new session must start after the current one");
  if (await ctx.db.count(s.challans, eq(s.challans.lifecycle, "DRAFT"))) throw new AppError("Issue or void every draft challan first");
  if (await ctx.db.count(s.payments, eq(s.payments.state, "PENDING"))) throw new AppError("Decide every payment waiting for approval first");
  const [classes, sections, students] = await Promise.all([
    ctx.db.list(s.classes, { where: and(eq(s.classes.sessionId, old.id), eq(s.classes.active, true)), orderBy: asc(s.classes.sortOrder) }), ctx.db.list(s.sections, { where: eq(s.sections.active, true) }), ctx.db.list(s.students, { where: and(eq(s.students.sessionId, old.id), eq(s.students.status, "active")) }),
  ]);
  const sid = newId(), copy = new Map(classes.map((c) => [c.id, newId()])), secCopy = new Map<string, string>(), stmts: Stmt[] = [
    ctx.db.update(s.academicSessions, { status: "closed" }, eq(s.academicSessions.id, old.id)),
    ctx.db.insert(s.academicSessions, { id: sid, name: i.name, startsOn: i.startsOn, endsOn: i.endsOn, status: "active" }),
  ];
  for (const c of classes) {
    const n = ctx.db.number("class", "CLS-{NNNN}", ctx.today);
    stmts.push(n.take, ctx.db.insert(s.classes, { id: copy.get(c.id)!, code: n.value, name: c.name, sessionId: sid, teacherStaffId: c.teacherStaffId, feePackageId: c.feePackageId, capacity: c.capacity, sortOrder: c.sortOrder }));
    for (const x of sections.filter((y) => y.classId === c.id)) { const nid = newId(); secCopy.set(`${c.id}:${x.name}`, nid); stmts.push(ctx.db.insert(s.sections, { id: nid, classId: copy.get(c.id)!, name: x.name })); }
  }
  const bal = await balances(ctx, students.map((x) => x.id)), names = new Map(sections.map((x) => [x.id, x.name])); let promoted = 0, graduated = 0, repeated = 0;
  for (const st of students) {
    const repeat = i.repeatStudentIds.includes(st.id), to = repeat ? st.classId : i.mapping.find((m) => m.classId === st.classId)?.toClassId;
    if (!to) throw new AppError(`Choose where ${classes.find((c) => c.id === st.classId)?.name ?? "every class"} goes`);
    if (to !== "graduate" && !copy.has(to)) throw new AppError("Unknown class in the mapping");
    const done = to === "graduate"; done ? graduated++ : repeat || to === st.classId ? repeated++ : promoted++;
    const section = done ? null : secCopy.get(`${to}:${names.get(st.sectionId ?? "") ?? ""}`) ?? null, classId = done ? st.classId : copy.get(to)!;
    stmts.push(ctx.db.update(s.enrollments, { outcome: done ? "graduated" : repeat ? "repeated" : "promoted" }, and(eq(s.enrollments.studentId, st.id), eq(s.enrollments.sessionId, old.id))!));
    if (done) { stmts.push(ctx.db.update(s.students, { status: "graduated" }, eq(s.students.id, st.id))); continue; }
    stmts.push(ctx.db.update(s.students, { sessionId: sid, classId, sectionId: section, classAdmissionDate: i.startsOn }, eq(s.students.id, st.id)), ctx.db.insert(s.enrollments, { id: newId(), studentId: st.id, sessionId: sid, classId, sectionId: section }));
    const b = bal.get(st.id) ?? 0;
    if (b) for (const [kind, sess, amt] of [["carry_out", old.id, -b], ["carry_in", sid, b]] as const) stmts.push(ctx.db.insert(s.ledger, { id: newId(), studentId: st.id, sessionId: sess, type: "CARRY_FORWARD", kind, amountPaisa: amt, onceKey: `${kind}:${sid}:${st.id}`, month: monthOf(ctx.today), date: ctx.today, note: kind === "carry_out" ? `Carried to ${i.name}` : `Brought from ${old.name}`, userId: ctx.user.id }));
  }
  stmts.push(audit(ctx, { action: "session.rollover", entity: "session", entityId: sid, label: `${old.name} to ${i.name}`, new: { promoted, repeated, graduated }, reason: i.reason }));
  await commit(ctx, stmts);
  return { sessionId: sid, promoted, repeated, graduated };
}
