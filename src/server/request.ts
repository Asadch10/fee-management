import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { can, makeCtx, type Ctx } from "./context";
import { makeAuth } from "./auth";
import { fileStore } from "./storage";
import * as s from "./db/schema";
import { TenantDb, type Orm } from "./db/tenant-db";
import { AppError } from "@/lib/utils";
import type { Permission } from "@/lib/permissions";

export const getEnv = cache(async () => { const { env } = await getCloudflareContext({ async: true }); return { env: env as unknown as CloudflareEnv, orm: drizzle((env as unknown as CloudflareEnv).DB) as unknown as Orm }; });
export const getAuth = cache(async () => {
  const { env, orm } = await getEnv(), h = await headers();
  const origin = env.BETTER_AUTH_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return makeAuth(orm, env, origin);
});
export const getUser = cache(async () => (await (await getAuth()).api.getSession({ headers: await headers() }))?.user ?? null);
export const isSuper = (u: { platformRole?: string | null } | null) => u?.platformRole === "super";

export const getCtx = cache(async (): Promise<Ctx | null> => {
  const u = await getUser();
  if (!u) return null;
  const { env, orm } = await getEnv();
  const [m] = await orm.select({ member: s.memberships, role: s.roles, school: s.tenants }).from(s.memberships).innerJoin(s.roles, eq(s.roles.id, s.memberships.roleId)).innerJoin(s.tenants, eq(s.tenants.id, s.memberships.tenantId)).where(eq(s.memberships.userId, u.id)).limit(1);
  if (!m || !m.member.active || m.role.tenantId !== m.member.tenantId) return null;
  return makeCtx({ db: new TenantDb(orm, m.member.tenantId), school: m.school, files: fileStore(env), cnicKey: env.CNIC_KEY, user: { id: u.id, name: u.name, email: u.email }, role: { key: m.role.key, name: m.role.name }, permissions: m.role.permissions, staffId: m.member.staffId });
});
/** For pages: signed in, in a school, and allowed. */
export async function pageCtx(...ps: Permission[]): Promise<Ctx> {
  const c = await getCtx();
  if (!c) redirect(isSuper(await getUser()) ? "/platform" : "/login");
  if (ps.length && !ps.some((p) => can(c, p))) redirect("/dashboard");
  return c;
}
/** For pages: a record that is missing, or belongs to another school, shows the not-found page. */
export async function found<T>(load: Promise<T>): Promise<T> {
  try { return await load; } catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
}
