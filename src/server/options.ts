import { and, asc, eq, sql } from "drizzle-orm";
import * as s from "./db/schema";
import type { Ctx } from "./context";
import { visibleClasses } from "./services/students";
/** Choices for selects, read once per page. */
export const customOption = (f: typeof s.customFields.$inferSelect) => ({ label: f.label, value: [f.id, f.type, f.required ? 1 : 0, ...(f.options ?? [])].join("|") });
export async function customFields(ctx: Ctx, target: "student" | "staff") { return ctx.db.list(s.customFields, { where: and(eq(s.customFields.target, target), eq(s.customFields.active, true)), orderBy: asc(s.customFields.sortOrder) }); }
export async function classOptions(ctx: Ctx) {
  const [only, classes, sections] = await Promise.all([visibleClasses(ctx),
    ctx.db.select({ id: s.classes.id, name: s.classes.name, code: s.classes.code, packageId: s.classes.feePackageId }, s.classes, { join: [[s.academicSessions, eq(s.academicSessions.id, s.classes.sessionId)]], where: and(eq(s.classes.active, true), eq(s.academicSessions.status, "active")), orderBy: [asc(s.classes.sortOrder)] }),
    ctx.db.list(s.sections, { where: eq(s.sections.active, true), orderBy: asc(s.sections.name) }),
  ]);
  return classes.filter((c) => !only || only.includes(c.id)).map((c) => ({ ...c, sections: sections.filter((x) => x.classId === c.id).map((x) => ({ id: x.id, name: x.name })) }));
}
export type ClassOption = Awaited<ReturnType<typeof classOptions>>[number];
export async function methodOptions(ctx: Ctx) { return ctx.db.list(s.paymentMethods, { where: eq(s.paymentMethods.active, true), orderBy: asc(s.paymentMethods.sortOrder) }); }
export async function feeOptions(ctx: Ctx) {
  const [components, discounts, packages] = await Promise.all([ctx.db.list(s.feeComponents, { where: eq(s.feeComponents.active, true), orderBy: asc(s.feeComponents.sortOrder) }), ctx.db.list(s.discountTypes, { where: and(eq(s.discountTypes.active, true), sql`${s.discountTypes.kind} <> 'sibling'`) }), ctx.db.list(s.feePackages, { where: eq(s.feePackages.active, true) })]);
  return { components: components.map(({ id, name, recurring }) => ({ id, name, recurring })), discounts: discounts.map(({ id, name, unit, value, requiresReason }) => ({ id, name, unit, value, requiresReason })), packages: packages.map(({ id, name, items }) => ({ id, name, items })) };
}
export type FeeOptions = Awaited<ReturnType<typeof feeOptions>>;
