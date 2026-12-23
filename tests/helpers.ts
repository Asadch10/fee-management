import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { readFileSync, readdirSync } from "node:fs";
import * as s from "@/server/db/schema";
import { TenantDb, type Orm } from "@/server/db/tenant-db";
import { makeCtx, type Ctx } from "@/server/context";
import { registerSchool } from "@/server/services/schools";
import { admitStudent } from "@/server/services/students";
import { saveClass } from "@/server/services/config";
import { createJob, issueChallans, stepJob } from "@/server/services/challans";
import { recordPayment } from "@/server/services/payments";
import { admitSchema, generateSchema, paymentSchema } from "@/schemas";
import { newId } from "@/lib/utils";

/** A real D1 (workerd's SQLite) with the real migrations, so triggers and batch() behave as in production. */
export async function openDb() {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {}", d1Databases: ["DB"], compatibilityDate: "2025-01-01" }));
  const d1 = (await mf.getD1Database("DB")) as unknown as D1Database;
  for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort())
    await d1.batch(readFileSync(`migrations/${f}`, "utf8").split("--> statement-breakpoint").map((q) => q.split("\n").filter((l) => !l.startsWith("--")).join("\n").trim()).filter(Boolean).map((q) => d1.prepare(q)));
  return { orm: drizzle(d1) as unknown as Orm, d1, close: () => mf.dispose() };
}
export const NOW = Date.parse("2026-12-15T07:00:00Z");
const files = new Map<string, { bytes: Uint8Array; mime: string }>();
let seq = 0;
export async function school(orm: Orm, name = "Test School") {
  const n = ++seq;
  const { tenantId, userId } = await registerSchool(orm, { schoolName: name, address: "12 Mall Road, Lahore", phone: "042 35761234", email: "office@example.com", principalName: "Owner", sessionName: "2026-2027", timezone: "Asia/Karachi", adminEmail: `owner${n}@example.com`, password: "correct horse battery" }, null);
  const as = async (role: string, id = newId(), staffId: string | null = null): Promise<Ctx> => {
    const db = new TenantDb(orm, tenantId), [t] = await orm.select().from(s.tenants).where(eq(s.tenants.id, tenantId)), r = (await db.find(s.roles, eq(s.roles.key, role)))!;
    return makeCtx({ db, school: t, files: { put: async (k, bytes, mime) => void files.set(k, { bytes, mime }), get: async (k) => files.get(k) ?? null }, cnicKey: "test-key", user: { id, name: role, email: "" }, role: r, permissions: r.permissions, staffId, now: NOW });
  };
  const owner = await as("owner", userId), sess = (await owner.db.find(s.academicSessions, eq(s.academicSessions.status, "active")))!;
  const comps = await owner.db.list(s.feeComponents), comp = (n: string) => comps.find((c) => c.name === n)!.id;
  const methods = await owner.db.list(s.paymentMethods), method = (n: string) => methods.find((m) => m.name === n)!.id;
  const classId = await saveClass(owner, null, { name: "Class 5", sessionId: sess.id, teacherStaffId: null, feePackageId: null, capacity: null, sections: ["A", "B"], active: true });
  return { tenantId, owner, as, sess, comp, method, classId };
}
export type School = Awaited<ReturnType<typeof school>>;
export const admit = (h: School, o: Record<string, unknown> = {}) =>
  admitStudent(h.owner, admitSchema.parse({ name: "Ayesha Khan", gender: "female", admissionDate: "2026-04-01", father: { name: "Imran Khan", phone: "0300 1234567", cnic: "35202-1234567-1" }, mother: {}, emergency: {}, classId: h.classId, items: [{ componentId: h.comp("Monthly tuition"), amountPaisa: 450000 }], discounts: [], custom: {}, ...o }));
export async function generate(h: School, o: Record<string, unknown> = {}) {
  const job = await createJob(h.owner, generateSchema.parse({ scope: "all", month: "2026-12", dueDate: "2026-12-20", includePrevious: true, ...o }));
  let r; do r = await stepJob(h.owner, job.id); while (!r.finished);
  return r;
}
export async function issued(h: School, studentId: string, o: Record<string, unknown> = {}) {
  await generate(h, { scope: "students", studentIds: [studentId], ...o });
  const c = (await h.owner.db.list(s.challans, { where: eq(s.challans.studentId, studentId) })).find((x) => x.lifecycle === "DRAFT")!;
  await issueChallans(h.owner, [c.id]);
  return h.owner.db.get(s.challans, c.id);
}
export const pay = (h: School, ctx: Ctx, o: Record<string, unknown>) => recordPayment(ctx, paymentSchema.parse({ methodId: h.method("Cash"), date: "2026-12-15", ...o }));
export async function proof(ctx: Ctx, hash = newId()) { const id = newId(); await ctx.db.batch([ctx.db.insert(s.files, { id, key: `${ctx.db.tenantId}/proof/${id}.png`, kind: "proof", name: "p.png", mime: "image/png", size: 10, hash, uploadedBy: ctx.user.id })]); return id; }
