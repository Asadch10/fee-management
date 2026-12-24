import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import * as v from "@/schemas";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { ALL_PERMISSIONS, APPROVER_ROLES, DEFAULT_ROLES, RESTRICTED_TO_APPROVERS, TEACHER_ALLOWED, type Permission } from "@/lib/permissions";
import { AppError, newId } from "@/lib/utils";
import { hashPassword } from "../crypto";
import * as s from "../db/schema";
import type { Orm, Stmt } from "../db/tenant-db";
import { audit, commit, need, type Ctx } from "../context";

type Out<T extends z.ZodType> = z.output<T>;
/** The simple lists: one table each, created, renamed, reordered and archived the same way. */
const LISTS = {
  component: { table: s.feeComponents, schema: v.componentSchema, label: "Fee component" },
  package: { table: s.feePackages, schema: v.packageSchema, label: "Fee package" },
  discount: { table: s.discountTypes, schema: v.discountSchema, label: "Discount type" },
  category: { table: s.expenseCategories, schema: v.nameSchema, label: "Expense category" },
  designation: { table: s.designations, schema: v.nameSchema, label: "Designation" },
  account: { table: s.accounts, schema: v.accountSchema, label: "Account" },
  field: { table: s.customFields, schema: v.customFieldSchema, label: "Custom field" },
} as const;
export type ListKind = keyof typeof LISTS;
export const isListKind = (k: string): k is ListKind => k in LISTS;

export async function saveListItem(ctx: Ctx, kind: ListKind, id: string | null, input: unknown) {
  need(ctx, "settings.manage");
  const L = LISTS[kind], table = L.table as unknown as typeof s.expenseCategories, data = L.schema.parse(input) as Record<string, unknown> & { name?: string; label?: string };
  const label = String(data.name ?? data.label);
  if (kind === "package") {
    const known = new Set((await ctx.db.list(s.feeComponents)).map((c) => c.id));
    if ((data.items as s.FeeItem[]).some((i) => !known.has(i.componentId))) throw new AppError("Unknown fee component");
  }
  if (id) {
    const old = await ctx.db.get(table, id, L.label);
    await commit(ctx, [ctx.db.update(table, data as never, eq(table.id, id)), audit(ctx, { action: `${kind}.update`, entity: kind, entityId: id, label, old, new: data })]);
    return id;
  }
  const nid = newId(), hasOrder = "sortOrder" in table;
  const sortOrder = hasOrder ? (await ctx.db.count(table)) : 0;
  await commit(ctx, [ctx.db.insert(table, { id: nid, ...data, ...(hasOrder ? { sortOrder } : {}) } as never), audit(ctx, { action: `${kind}.create`, entity: kind, entityId: nid, label, new: data })]);
  return nid;
}
export async function moveListItem(ctx: Ctx, kind: ListKind, id: string, dir: -1 | 1) {
  need(ctx, "settings.manage");
  const table = LISTS[kind].table as unknown as typeof s.expenseCategories;
  const rows = await ctx.db.list(table, { orderBy: [asc(table.sortOrder), asc(table.createdAt)] });
  const i = rows.findIndex((r) => r.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await commit(ctx, [...rows.flatMap((r, n) => (r.sortOrder === n ? [] : [ctx.db.update(table, { sortOrder: n }, eq(table.id, r.id))])), audit(ctx, { action: `${kind}.reorder`, entity: kind, entityId: id, label: rows[j].name ?? "", new: { position: j + 1 } })]);
}

export async function saveProfile(ctx: Ctx, orm: Orm, input: Out<typeof v.profileSchema>) {
  need(ctx, "settings.manage");
  for (const k of [input.logoKey, input.signatureKey]) if (k && !(await ctx.db.find(s.files, eq(s.files.key, k)))) throw new AppError("Upload the image again");
  const { settings: _s, ...old } = ctx.school;
  await commit(ctx, [orm.update(s.tenants).set(input).where(eq(s.tenants.id, ctx.db.tenantId)) as never, audit(ctx, { action: "school.update", entity: "school", entityId: ctx.db.tenantId, label: input.name, old, new: input })]);
}
export async function saveSettings(ctx: Ctx, orm: Orm, patch: Partial<Settings>, action: string) {
  need(ctx, "settings.manage");
  const next = { ...ctx.settings, ...patch };
  const old = Object.fromEntries(Object.keys(patch).map((k) => [k, ctx.settings[k as keyof Settings]]));
  await commit(ctx, [orm.update(s.tenants).set({ settings: next }).where(eq(s.tenants.id, ctx.db.tenantId)) as never, audit(ctx, { action, entity: "settings", entityId: ctx.db.tenantId, label: action.split(".")[1], old, new: patch })]);
}
/** Turns online payment on or off, and sets the one QR code and WhatsApp number that print on new challans. */
export async function saveWaysToPay(ctx: Ctx, orm: Orm, i: Out<typeof v.waysToPaySchema>) {
  need(ctx, "settings.manage");
  const m = await ctx.db.find(s.paymentMethods, eq(s.paymentMethods.kind, "online")); if (!m) throw new AppError("Online payment is not set up for this school");
  if (i.qrKey && !(await ctx.db.find(s.files, and(eq(s.files.key, i.qrKey), eq(s.files.kind, "qr"))!))) throw new AppError("Upload the QR code again");
  const old = { online: m.active, qrKey: m.qrKey, show: m.showQr, whatsapp: ctx.settings.whatsapp.number };
  await commit(ctx, [
    ctx.db.update(s.paymentMethods, { active: i.online, qrKey: i.qrKey, showQr: i.show && !!i.qrKey }, eq(s.paymentMethods.id, m.id)),
    orm.update(s.tenants).set({ settings: { ...ctx.settings, whatsapp: { number: i.whatsapp } } }).where(eq(s.tenants.id, ctx.db.tenantId)) as never,
    audit(ctx, { action: "settings.payments", entity: "settings", entityId: m.id, label: "payments", old, new: i }),
  ]);
}
export const resetSettings = (ctx: Ctx, orm: Orm, key: "numbering" | "billing" | "dashboard") =>
  saveSettings(ctx, orm, key === "billing" ? { approvalThresholdPaisa: DEFAULT_SETTINGS.approvalThresholdPaisa, dueDay: DEFAULT_SETTINGS.dueDay, lateFee: DEFAULT_SETTINGS.lateFee } : { [key]: DEFAULT_SETTINGS[key] }, `settings.${key}_reset`);

export async function saveSession(ctx: Ctx, id: string | null, input: Out<typeof v.sessionSchema>) {
  need(ctx, "settings.manage");
  if (id) {
    const old = await ctx.db.get(s.academicSessions, id, "Session");
    if (old.status === "closed") throw new AppError("A closed session is read-only");
    await commit(ctx, [ctx.db.update(s.academicSessions, input, eq(s.academicSessions.id, id)), audit(ctx, { action: "session.update", entity: "session", entityId: id, label: input.name, old, new: input })]);
    return id;
  }
  const nid = newId();
  await commit(ctx, [ctx.db.insert(s.academicSessions, { id: nid, ...input, status: "upcoming" }), audit(ctx, { action: "session.create", entity: "session", entityId: nid, label: input.name, new: input })]);
  return nid;
}
export async function activeSession(ctx: Ctx) {
  const x = await ctx.db.find(s.academicSessions, eq(s.academicSessions.status, "active"));
  if (!x) throw new AppError("There is no active session. Start one from Session rollover.");
  return x;
}

export async function saveClass(ctx: Ctx, id: string | null, input: Out<typeof v.classSchema>) {
  need(ctx, "settings.manage");
  const { sections: names, ...data } = input, sess = await ctx.db.get(s.academicSessions, data.sessionId, "Session");
  if (sess.status === "closed") throw new AppError("A closed session is read-only");
  if (data.feePackageId) await ctx.db.get(s.feePackages, data.feePackageId, "Fee package");
  if (data.teacherStaffId) await ctx.db.get(s.staff, data.teacherStaffId, "Class teacher");
  const cid = id ?? newId(), stmts: Stmt[] = [];
  const existing = id ? await ctx.db.list(s.sections, { where: eq(s.sections.classId, id) }) : [];
  if (id) {
    const old = await ctx.db.get(s.classes, id, "Class");
    if (old.sessionId !== data.sessionId) throw new AppError("A class cannot move to another session. Use session rollover.");
    stmts.push(ctx.db.update(s.classes, data, eq(s.classes.id, id)), audit(ctx, { action: "class.update", entity: "class", entityId: id, label: data.name, old: { ...old, sections: existing.filter((x) => x.active).map((x) => x.name) }, new: input }));
  } else {
    const n = ctx.db.number("class", "CLS-{NNNN}", ctx.today);
    stmts.push(n.take, ctx.db.insert(s.classes, { id: cid, code: n.value, ...data, sortOrder: await ctx.db.count(s.classes, eq(s.classes.sessionId, data.sessionId)) }), audit(ctx, { action: "class.create", entity: "class", entityId: cid, label: data.name, new: input }));
  }
  for (const name of names) {
    const e = existing.find((x) => x.name === name);
    if (!e) stmts.push(ctx.db.insert(s.sections, { id: newId(), classId: cid, name })); else if (!e.active) stmts.push(ctx.db.update(s.sections, { active: true }, eq(s.sections.id, e.id)));
  }
  for (const e of existing) if (e.active && !names.includes(e.name)) {
    if (await ctx.db.count(s.students, and(eq(s.students.sectionId, e.id), eq(s.students.status, "active")))) throw new AppError(`Section ${e.name} still has students. Move them first.`);
    stmts.push(ctx.db.update(s.sections, { active: false }, eq(s.sections.id, e.id)));
  }
  await commit(ctx, stmts);
  return cid;
}

export async function saveRole(ctx: Ctx, id: string, input: Out<typeof v.roleSchema>) {
  need(ctx, "roles.manage");
  const old = await ctx.db.get(s.roles, id, "Role");
  let perms = input.permissions.filter((p): p is Permission => ALL_PERMISSIONS.includes(p as Permission));
  if (old.key === "owner") perms = ALL_PERMISSIONS; // a school can never lock itself out
  if (old.key === "teacher") perms = perms.filter((p) => TEACHER_ALLOWED.includes(p));
  if (!APPROVER_ROLES.includes(old.key)) perms = perms.filter((p) => !RESTRICTED_TO_APPROVERS.includes(p));
  await commit(ctx, [ctx.db.update(s.roles, { name: input.name, permissions: perms }, eq(s.roles.id, id)), audit(ctx, { action: "role.update", entity: "role", entityId: id, label: input.name, old: { name: old.name, permissions: old.permissions }, new: { name: input.name, permissions: perms } })]);
}
export async function resetRole(ctx: Ctx, id: string) {
  const r = await ctx.db.get(s.roles, id, "Role"), d = DEFAULT_ROLES.find((x) => x.key === r.key)!;
  return saveRole(ctx, id, { name: d.name, permissions: d.permissions });
}
export async function createUser(ctx: Ctx, orm: Orm, input: Out<typeof v.userSchema>) {
  need(ctx, "roles.manage");
  const role = await ctx.db.get(s.roles, input.roleId, "Role");
  if (input.staffId) await ctx.db.get(s.staff, input.staffId, "Staff member");
  if (role.key === "teacher" && !input.staffId) throw new AppError("Link a teacher login to a staff member, so they see only their own class");
  const uid = newId(), now = new Date();
  await commit(ctx, [
    orm.insert(s.user).values({ id: uid, name: input.name, email: input.email, createdAt: now, updatedAt: now }) as never,
    orm.insert(s.account).values({ id: newId(), accountId: uid, providerId: "credential", userId: uid, password: await hashPassword(input.password), createdAt: now, updatedAt: now }) as never,
    ctx.db.insert(s.memberships, { id: newId(), userId: uid, roleId: role.id, staffId: input.staffId }),
    audit(ctx, { action: "user.create", entity: "user", entityId: uid, label: input.name, new: { email: input.email, role: role.name } }),
  ]);
}
export async function updateMember(ctx: Ctx, orm: Orm, id: string, input: { roleId: string; active: boolean }, why: string) {
  need(ctx, "roles.manage");
  const m = await ctx.db.get(s.memberships, id, "User"), role = await ctx.db.get(s.roles, input.roleId, "Role"), old = await ctx.db.get(s.roles, m.roleId, "Role");
  if (m.userId === ctx.user.id) throw new AppError("You cannot change your own access");
  if (old.key === "owner" && (role.key !== "owner" || !input.active)) {
    if ((await ctx.db.count(s.memberships, and(eq(s.memberships.roleId, old.id), eq(s.memberships.active, true)))) < 2) throw new AppError("Keep at least one active owner");
  }
  if (role.key === "teacher" && !m.staffId) throw new AppError("This login is not linked to a staff member");
  await commit(ctx, [
    ctx.db.update(s.memberships, input, eq(s.memberships.id, id)),
    ...(input.active ? [] : [orm.delete(s.session).where(eq(s.session.userId, m.userId)) as never]),
    audit(ctx, { action: "user.access", entity: "user", entityId: m.userId, label: role.name, old: { role: old.name, active: m.active }, new: { role: role.name, active: input.active }, reason: why }),
  ]);
}
export async function listUsers(ctx: Ctx, orm: Orm) {
  need(ctx, "roles.manage");
  return orm.select({ id: s.memberships.id, userId: s.user.id, name: s.user.name, email: s.user.email, roleId: s.memberships.roleId, active: s.memberships.active, staffId: s.memberships.staffId, last: sql<number | null>`(select max(updated_at) from session x where x.user_id = user.id)` })
    .from(s.memberships).innerJoin(s.user, eq(s.user.id, s.memberships.userId)).where(eq(s.memberships.tenantId, ctx.db.tenantId)).orderBy(asc(s.user.name));
}
