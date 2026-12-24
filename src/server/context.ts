import { TEACHER_ALLOWED, type Permission } from "@/lib/permissions";
import { todayIn } from "@/lib/dates";
import { AppError, newId } from "@/lib/utils";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { auditLog, type tenants } from "./db/schema";
import type { Stmt, TenantDb } from "./db/tenant-db";
import type { FileStore } from "./storage";

export type School = typeof tenants.$inferSelect;
export type Ctx = {
  db: TenantDb; school: School; settings: Settings; files: FileStore; cnicKey: string;
  user: { id: string; name: string; email: string }; role: { key: string; name: string }; permissions: ReadonlySet<string>; staffId: string | null;
  today: string;
};
export function makeCtx(o: Omit<Ctx, "settings" | "today" | "permissions"> & { permissions: string[]; now?: number }): Ctx {
  const allowed = o.role.key === "teacher" ? o.permissions.filter((p) => TEACHER_ALLOWED.includes(p as Permission)) : o.permissions;
  return { ...o, permissions: new Set(allowed), settings: { ...DEFAULT_SETTINGS, ...o.school.settings }, today: todayIn(o.school.timezone, o.now) };
}
export const can = (ctx: Ctx, p: Permission) => ctx.permissions.has(p);
/** Called first in every service function, so no route can forget it. */
export function need(ctx: Ctx, ...ps: Permission[]) {
  if (ctx.school.status !== "active") throw new AppError("This school is suspended. Contact support.", 403);
  if (!ps.some((p) => ctx.permissions.has(p))) throw new AppError("Your role does not allow this", 403);
}
export function audit(ctx: Ctx, a: { action: string; entity: string; entityId: string; label: string; old?: unknown; new?: unknown; reason?: string | null }): Stmt {
  return ctx.db.insert(auditLog, { id: newId(), userId: ctx.user.id, userName: ctx.user.name, action: a.action, entity: a.entity, entityId: a.entityId, label: a.label, oldValue: a.old ?? null, newValue: a.new ?? null, reason: a.reason ?? null });
}
const MESSAGES: [RegExp, string][] = [
  [/payments\.reference/, "That reference number is already used for this payment method"],
  [/ledger_entries\.once_key|cashbook_entries\.once_key/, "This was already posted. Refresh to see the current state."],
  [/students\.admission_no/, "That admission number is already in use"],
  [/challans\.tenant_id, challans\.student_id/, "This student already has a challan for that month"],
  [/salary_records/, "This person already has a salary record for that month"],
  [/user\.email/, "An account with that email already exists"],
  [/academic_sessions\.name|sections\.name/, "That name is already in use"],
  [/guard: ([^:]+?)(?::|$)/, "$1"],
];
/** Turns constraint and trigger failures into something a person can act on. The batch has already been rolled back. */
export async function commit(ctx: Ctx, stmts: Stmt[]) {
  try { await ctx.db.batch(stmts); } catch (e) { throw friendly(e); }
}
export function friendly(e: unknown): Error {
  if (e instanceof AppError) return e;
  const raw = [e, (e as Error)?.cause].map((x) => String((x as Error)?.message ?? "")).join(" | ");
  const g = /guard: ([^:|]+)/.exec(raw);
  if (g) return new AppError(g[1].trim(), 409);
  for (const [re, msg] of MESSAGES) if (re.test(raw)) return new AppError(msg, 409);
  return e as Error;
}
