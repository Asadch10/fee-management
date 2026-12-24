"use server";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import * as v from "@/schemas";
import { DASHBOARD_ACTIONS, DASHBOARD_CARDS } from "@/lib/settings";
import { AppError, newId } from "@/lib/utils";
import { act, run } from "@/server/action";
import { sha256 } from "@/server/crypto";
import { getAuth, getEnv, getUser, isSuper } from "@/server/request";
import { fileStore } from "@/server/storage";
import { checkFile } from "@/server/uploads";
import * as challans from "@/server/services/challans";
import * as config from "@/server/services/config";
import * as payments from "@/server/services/payments";
import { rollover } from "@/server/services/rollover";
import * as schools from "@/server/services/schools";
import * as staff from "@/server/services/staff";
import * as students from "@/server/services/students";
import * as templates from "@/server/services/templates";

const fresh = <T,>(x: T) => { revalidatePath("/", "layout"); return x; };
const one = z.object({ id: v.id }), why = z.object({ id: v.id, reason: v.reason }), nid = v.id.nullish().transform((x) => x ?? null), orm = async () => (await getEnv()).orm;

/* ---------- account ---------- */
export async function register(form: FormData) {
  return run(async () => {
    const input = v.registerSchema.parse(Object.fromEntries([...form].filter(([k]) => k !== "logo"))), file = form.get("logo"), { env, orm } = await getEnv();
    let logo = null;
    if (file instanceof File && file.size) {
      const bytes = new Uint8Array(await file.arrayBuffer()), t = checkFile("logo", bytes), key = `${newId()}/logo/${newId()}.${t.ext}`;
      await fileStore(env).put(key, bytes, t.mime); logo = { key, name: file.name.slice(0, 120), mime: t.mime, size: bytes.length, hash: await sha256(bytes) };
    }
    await schools.registerSchool(orm, input, logo);
    await (await getAuth()).api.signInEmail({ body: { email: input.adminEmail, password: input.password }, headers: await headers() });
    return true;
  });
}
export async function signIn(input: unknown) {
  return run(async () => {
    const { email, password } = v.loginSchema.parse(input), a = await getAuth(), h = new Headers(await headers()); h.set("content-type", "application/json"); h.delete("content-length");
    // Through the handler rather than the API, so the sign-in rate limit applies.
    const origin = a.options.baseURL as string; h.set("origin", origin);
    const r = await a.handler(new Request(`${origin}/api/auth/sign-in/email`, { method: "POST", headers: h, body: JSON.stringify({ email: email.toLowerCase(), password }) }));
    if (r.status === 429) throw new AppError("Too many attempts. Wait a minute and try again.");
    if (!r.ok) throw new AppError("That email and password do not match");
    // nextCookies() leaves routed responses alone, so the session cookie is copied across here.
    const jar = await cookies();
    for (const line of r.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(/;\s*/), i = pair.indexOf("="), at = Object.fromEntries(attrs.map((x) => { const [k, ...v] = x.split("="); return [k.toLowerCase(), v.join("=") || true]; }));
      jar.set(pair.slice(0, i), decodeURIComponent(pair.slice(i + 1)), { path: "/", httpOnly: !!at.httponly, secure: !!at.secure, sameSite: "lax", ...(at["max-age"] ? { maxAge: Number(at["max-age"]) } : {}) });
    }
    return true;
  });
}
export async function signOut() { return run(async () => { await (await getAuth()).api.signOut({ headers: await headers() }); return true; }); }
export async function setSchoolStatus(input: unknown) {
  return run(async () => {
    const u = await getUser(); if (!isSuper(u)) throw new AppError("Not allowed", 403);
    const i = z.object({ id: v.id, status: z.enum(["active", "suspended"]), reason: v.reason }).parse(input); await schools.setSchoolStatus(await orm(), u!, i.id, i.status, i.reason); return fresh(true);
  });
}
/* ---------- configuration ---------- */
export const saveListItem = act(z.object({ kind: z.string().refine(config.isListKind), id: nid, data: z.unknown() }), async (c, i) => fresh(await config.saveListItem(c, i.kind as config.ListKind, i.id, i.data)));
export const moveListItem = act(z.object({ kind: z.string().refine(config.isListKind), id: v.id, dir: z.union([z.literal(-1), z.literal(1)]) }), async (c, i) => fresh(await config.moveListItem(c, i.kind as config.ListKind, i.id, i.dir)));
export const saveProfile = act(v.profileSchema, async (c, i) => fresh(await config.saveProfile(c, await orm(), i)));
export const saveNumbering = act(v.numberingSchema, async (c, i) => fresh(await config.saveSettings(c, await orm(), { numbering: i }, "settings.numbering")));
export const saveBilling = act(v.billingSchema, async (c, i) => fresh(await config.saveSettings(c, await orm(), i, "settings.billing")));
export const saveWaysToPay = act(v.waysToPaySchema, async (c, i) => fresh(await config.saveWaysToPay(c, await orm(), i)));
export const saveDashboard = act(z.object({ cards: z.array(z.string()), actions: z.array(z.string()) }), async (c, i) => fresh(await config.saveSettings(c, await orm(), { dashboard: { cards: i.cards.filter((k) => k in DASHBOARD_CARDS), actions: i.actions.filter((k) => k in DASHBOARD_ACTIONS) } }, "settings.dashboard")));
export const dismissChecklist = act(z.object({}), async (c) => fresh(await config.saveSettings(c, await orm(), { checklistDismissed: true }, "settings.checklist")));
export const resetSettings = act(z.object({ key: z.enum(["numbering", "billing", "dashboard"]) }), async (c, i) => fresh(await config.resetSettings(c, await orm(), i.key)));
export const saveSession = act(z.object({ id: nid, data: v.sessionSchema }), async (c, i) => fresh(await config.saveSession(c, i.id, i.data)));
export const saveClass = act(z.object({ id: nid, data: v.classSchema }), async (c, i) => fresh(await config.saveClass(c, i.id, i.data)));
export const saveRole = act(z.object({ id: v.id, data: v.roleSchema }), async (c, i) => fresh(await config.saveRole(c, i.id, i.data)));
export const resetRole = act(one, async (c, i) => fresh(await config.resetRole(c, i.id)));
export const createUser = act(v.userSchema, async (c, i) => fresh(await config.createUser(c, await orm(), i)));
export const updateMember = act(z.object({ id: v.id, roleId: v.id, active: z.boolean(), reason: v.reason }), async (c, i) => fresh(await config.updateMember(c, await orm(), i.id, { roleId: i.roleId, active: i.active }, i.reason)));
export const runRollover = act(v.rolloverSchema, async (c, i) => fresh(await rollover(c, i)));
/* ---------- templates ---------- */
export const saveTemplate = act(z.object({ id: v.id, name: v.text("a name", 60), config: v.templateConfigSchema }), async (c, i) => fresh(await templates.saveTemplate(c, i.id, i.config, i.name)));
export const createTemplate = act(z.object({ type: z.enum(["challan", "receipt", "voucher", "defaulters", "statement"]), name: v.text("a name", 60), copyFrom: v.id.optional() }), async (c, i) => fresh(await templates.createTemplate(c, i.type, i.name, i.copyFrom)));
export const setTemplateState = act(z.object({ id: v.id, op: z.enum(["default", "archive", "restore"]) }), async (c, i) => fresh(await templates.setTemplateState(c, i.id, i.op)));
/* ---------- students ---------- */
export const admitStudent = act(v.admitSchema, async (c, i) => fresh(await students.admitStudent(c, i)));
export const updateStudent = act(z.object({ id: v.id, data: v.studentSchema }), async (c, i) => fresh(await students.updateStudent(c, i.id, i.data)));
export const setStudentStatus = act(z.object({ id: v.id, status: z.enum(["active", "inactive"]), reason: v.reason }), async (c, i) => fresh(await students.setStudentStatus(c, i.id, i.status, i.reason)));
export const promoteStudent = act(z.object({ id: v.id, classId: v.id, sectionId: v.optionalId, reason: v.reason }), async (c, i) => fresh(await students.promoteStudent(c, i.id, { classId: i.classId, sectionId: i.sectionId }, i.reason)));
export const matchGuardians = act(z.object({ cnic: z.string().nullish(), phone: z.string().nullish(), name: z.string().nullish(), exclude: z.string().optional() }), (c, i) => students.matchGuardians(c, i, i.exclude));
export const findStudents = act(z.object({ q: z.string().max(80) }), async (c, i) => (await students.searchStudents(c, { q: i.q, limit: 8 })).rows);
export const linkFamily = act(v.linkSchema, async (c, i) => fresh(await students.linkFamily(c, i)));
export const unlinkFamily = act(why, async (c, i) => fresh(await students.unlinkFamily(c, i.id, i.reason)));
export const mergeFamilies = act(v.mergeSchema, async (c, i) => fresh(await students.mergeFamilies(c, i)));
export const changeFees = act(v.feeChangeSchema, async (c, i) => fresh(await students.changeFees(c, i)));
/* ---------- challans ---------- */
export const createJob = act(v.generateSchema, challans.createJob);
export const stepJob = act(one, (c, i) => challans.stepJob(c, i.id));
export const updateDraft = act(v.draftSchema, async (c, i) => fresh(await challans.updateDraft(c, i)));
export const issueChallans = act(z.object({ ids: z.array(v.id).min(1).max(10) }), (c, i) => challans.issueChallans(c, i.ids));
export const changeDueDate = act(v.dueDateSchema, async (c, i) => fresh(await challans.changeDueDate(c, i)));
export const changeDueDates = act(v.dueDatesSchema, async (c, i) => fresh(await challans.changeDueDates(c, i)));
export const voidChallan = act(v.voidSchema, async (c, i) => fresh(await challans.voidChallan(c, i)));
export const recordPrint = act(z.object({ ids: z.array(v.id).max(60) }), async (c, i) => [...(await challans.recordPrint(c, i.ids))]);
export const runLateFees = act(z.object({}), async (c) => fresh(await challans.runLateFees(c)));
/* ---------- money ---------- */
export const openChallans = act(z.object({ studentId: v.id }), async (c, i) => { await students.studentFor(c, i.studentId); if (!c.permissions.has("payments.view")) throw new AppError("Your role does not allow this", 403); return { challans: await payments.openChallans(c, i.studentId), owed: (await challans.balances(c, [i.studentId])).get(i.studentId) ?? 0 }; });
export const recordPayment = act(v.paymentSchema, async (c, i) => fresh(await payments.recordPayment(c, i)));
export const decidePayment = act(z.object({ id: v.id, approve: z.boolean(), reason: v.optional(300) }), async (c, i) => fresh(await payments.decidePayment(c, i.id, i.approve, i.reason)));
export const reversePayment = act(why, async (c, i) => fresh(await payments.reversePayment(c, i.id, i.reason)));
export const adjustLedger = act(v.adjustmentSchema, async (c, i) => fresh(await payments.adjustLedger(c, i)));
/* ---------- staff, expenses, accounts ---------- */
export const saveStaff = act(z.object({ id: nid, data: v.staffSchema }), async (c, i) => fresh(await staff.saveStaff(c, i.id, i.data)));
export const changeSalary = act(v.salaryChangeSchema, async (c, i) => fresh(await staff.changeSalary(c, i)));
export const prepareSalaries = act(z.object({ month: v.month }), async (c, i) => fresh(await staff.prepareSalaries(c, i.month)));
export const saveSalaryRecord = act(v.salaryRecordSchema, async (c, i) => fresh(await staff.saveSalaryRecord(c, i)));
export const paySalary = act(v.salaryPaymentSchema, async (c, i) => fresh(await staff.paySalary(c, i)));
export const reverseSalary = act(why, async (c, i) => fresh(await staff.reverseSalary(c, i.id, i.reason)));
export const recordExpense = act(v.expenseSchema, async (c, i) => fresh(await staff.recordExpense(c, i)));
export const reverseExpense = act(why, async (c, i) => fresh(await staff.reverseExpense(c, i.id, i.reason)));
export const recordTransfer = act(v.transferSchema, async (c, i) => fresh(await staff.recordTransfer(c, i)));
export const setOpening = act(v.openingSchema, async (c, i) => fresh(await staff.setOpening(c, i)));
