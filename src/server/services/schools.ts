import { desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { registerSchema } from "@/schemas";
import { DEFAULT_ROLES } from "@/lib/permissions";
import { DEFAULT_CATEGORIES, DEFAULT_COMPONENTS, DEFAULT_DESIGNATIONS, DEFAULT_SETTINGS } from "@/lib/settings";
import { DEFAULT_CONFIGS, TEMPLATE_LABELS } from "@/lib/docs/config";
import { AppError, newId } from "@/lib/utils";
import { todayIn } from "@/lib/dates";
import { hashPassword } from "../crypto";
import * as s from "../db/schema";
import { TenantDb, type Orm, type Stmt } from "../db/tenant-db";
import { friendly } from "../context";

const code = () => "SCH-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[b % 31]).join("");
/** 2026-2027, 2026–27 and 2026 all start in the first year. Sessions run April to March, as most Pakistani schools do. */
function sessionDates(name: string, today: string) {
  const y = Number(/\d{4}/.exec(name)?.[0] ?? today.slice(0, 4));
  return { startsOn: `${y}-04-01`, endsOn: `${y + 1}-03-31` };
}
export async function registerSchool(orm: Orm, input: z.output<typeof registerSchema>, logo: { key: string; name: string; mime: string; size: number; hash: string } | null) {
  if ((await orm.select({ id: s.user.id }).from(s.user).where(eq(s.user.email, input.adminEmail)).limit(1)).length) throw new AppError("An account with that email already exists", 409);
  const tenantId = logo ? logo.key.split("/")[0] : newId(), userId = newId(), now = new Date(), db = new TenantDb(orm, tenantId);
  const roleIds = Object.fromEntries(DEFAULT_ROLES.map((r) => [r.key, newId()]));
  const cash = newId(), bank = newId();
  const stmts: Stmt[] = [
    orm.insert(s.tenants).values({ id: tenantId, code: code(), name: input.schoolName, logoKey: logo?.key ?? null, address: input.address, phone: input.phone, email: input.email, principalName: input.principalName, timezone: input.timezone, settings: DEFAULT_SETTINGS }) as never,
    orm.insert(s.user).values({ id: userId, name: input.principalName, email: input.adminEmail, createdAt: now, updatedAt: now }) as never,
    orm.insert(s.account).values({ id: newId(), accountId: userId, providerId: "credential", userId, password: await hashPassword(input.password), createdAt: now, updatedAt: now }) as never,
    ...DEFAULT_ROLES.map((r) => db.insert(s.roles, { id: roleIds[r.key], key: r.key, name: r.name, permissions: r.permissions })),
    db.insert(s.memberships, { id: newId(), userId, roleId: roleIds.owner }),
    db.insert(s.academicSessions, { id: newId(), name: input.sessionName, ...sessionDates(input.sessionName, todayIn(input.timezone)), status: "active" }),
    ...DEFAULT_COMPONENTS.map(([name, glLabel, recurring], i) => db.insert(s.feeComponents, { id: newId(), name, glLabel, recurring, sortOrder: i })),
    ...DEFAULT_CATEGORIES.map((name, i) => db.insert(s.expenseCategories, { id: newId(), name, sortOrder: i })),
    ...DEFAULT_DESIGNATIONS.map((name, i) => db.insert(s.designations, { id: newId(), name, sortOrder: i })),
    db.insert(s.accounts, { id: cash, name: "Cash", kind: "cash", sortOrder: 0 }), db.insert(s.accounts, { id: bank, name: "Bank", kind: "bank", sortOrder: 1 }),
    db.insert(s.paymentMethods, { id: newId(), kind: "cash", name: "Cash", accountId: cash, requiresReference: false, requiresProof: false, sortOrder: 0 }),
    db.insert(s.paymentMethods, { id: newId(), kind: "online", name: "Online", accountId: bank, requiresReference: true, requiresProof: true, sortOrder: 1 }),
    db.insert(s.discountTypes, { id: newId(), name: "Sibling discount", kind: "sibling", unit: "bps", value: 0, tiers: [{ childOrder: 2, value: 1000 }, { childOrder: 3, value: 2000 }], requiresReason: false, active: false }),
    db.insert(s.discountTypes, { id: newId(), name: "Scholarship", kind: "scholarship", unit: "bps", value: 5000 }),
    db.insert(s.discountTypes, { id: newId(), name: "Fixed concession", kind: "fixed", unit: "paisa", value: 50000 }),
    ...(logo ? [db.insert(s.files, { id: newId(), ...logo, kind: "logo", uploadedBy: userId })] : []),
    db.insert(s.auditLog, { id: newId(), userId, userName: input.principalName, action: "school.register", entity: "school", entityId: tenantId, label: input.schoolName }),
  ];
  for (const type of Object.keys(DEFAULT_CONFIGS) as s.TemplateType[]) {
    const tid = newId();
    stmts.push(db.insert(s.templates, { id: tid, type, name: `Standard ${TEMPLATE_LABELS[type].toLowerCase()}`, isDefault: true }), db.insert(s.templateVersions, { id: newId(), templateId: tid, version: 1, config: DEFAULT_CONFIGS[type], createdBy: userId }));
  }
  try { await db.batch(stmts); } catch (e) { throw friendly(e); }
  return { tenantId, userId };
}
/** Platform reporting for the Super Admin. Counts and status only, never money. */
export async function platformSchools(orm: Orm) {
  return orm.select({
    id: s.tenants.id, code: s.tenants.code, name: s.tenants.name, email: s.tenants.email, phone: s.tenants.phone, status: s.tenants.status, createdAt: s.tenants.createdAt,
    students: sql<number>`(select count(*) from students x where x.tenant_id = tenants.id and x.status = 'active')`, users: sql<number>`(select count(*) from memberships m where m.tenant_id = tenants.id)`,
  }).from(s.tenants).orderBy(desc(s.tenants.createdAt));
}
export async function setSchoolStatus(orm: Orm, actor: { id: string; name: string }, tenantId: string, status: "active" | "suspended", reason: string) {
  const [t] = await orm.select().from(s.tenants).where(eq(s.tenants.id, tenantId));
  if (!t) throw new AppError("School not found", 404);
  await orm.batch([
    orm.update(s.tenants).set({ status }).where(eq(s.tenants.id, tenantId)),
    orm.insert(s.auditLog).values({ id: newId(), tenantId, userId: actor.id, userName: `${actor.name} (platform)`, action: "school.status", entity: "school", entityId: tenantId, label: t.name, oldValue: t.status, newValue: status, reason }),
  ]);
}
