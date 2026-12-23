/* Builds a demo school by calling the real services against a throwaway D1 with the real migrations,
 * so the sample data obeys every rule the app does. Writes scripts/.out/{seed.sql,kv.json,logins.md}.
 *   npm run seed             uses .dev.vars, then load it with: npm run seed:local
 *   npm run seed -- .prod.vars   for a deployed database, then: npm run seed:remote
 * Every name, number and figure is invented. */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { eq, getTableName, is, sql } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import * as s from "@/server/db/schema";
import { TenantDb } from "@/server/db/tenant-db";
import { makeCtx } from "@/server/context";
import { hashPassword, sha256 } from "@/server/crypto";
import { createJob, issueChallans, runLateFees, stepJob } from "@/server/services/challans";
import { createUser, saveClass, saveListItem, saveSettings } from "@/server/services/config";
import { adjustLedger, decidePayment, openChallans, recordPayment } from "@/server/services/payments";
import { registerSchool } from "@/server/services/schools";
import * as st from "@/server/services/staff";
import { admitStudent, changeFees, linkFamily } from "@/server/services/students";
import { latestVersion, saveTemplate } from "@/server/services/templates";
import * as v from "@/schemas";
import { addDays, dueDateFor, monthOf, todayIn } from "@/lib/dates";
import { newId } from "@/lib/utils";
import { openDb } from "../tests/helpers";

const vars = Object.fromEntries(readFileSync(process.argv[2] ?? ".dev.vars", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
if (!vars.CNIC_KEY) throw new Error("CNIC_KEY is missing from the vars file");
const realNow = Date.now.bind(Date), TODAY = todayIn("Asia/Karachi", realNow());
/** The services stamp rows with the current time, so the clock is moved to when each thing would have happened. */
let clock = 0; Date.now = () => (clock += 1000);
const at = (day: string, hour = 9) => { clock = Math.min(Math.max(Date.parse(`${day}T0${hour}:00:00+05:00`), clock), realNow() - 60_000); };
let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const rs = (x: number) => x * 100, pw = () => randomBytes(9).toString("base64url");

const { orm, d1, close } = await openDb(), kv: { key: string; value: string; base64: true; metadata: { mime: string } }[] = [];
const months = [-2, -1, 0].map((k) => { const [y, m] = TODAY.split("-").map(Number), t = y * 12 + m - 1 + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; });
const year = Number(TODAY.slice(0, 4)) - (TODAY.slice(5) < "04-01" ? 1 : 0), start = addDays(`${months[0]}-01`, -20);
at(start);
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><path d="M120 8 224 44v76c0 58-44 94-104 112C60 214 16 178 16 120V44z" fill="#1f5a45"/><path d="M56 92c24-8 44-6 64 8 20-14 40-16 64-8v76c-24-8-44-6-64 8-20-14-40-16-64-8z" fill="#fff"/><path d="M120 100v76" stroke="#1f5a45" stroke-width="6"/></svg>`;
const logoBytes = new Uint8Array(await sharp(Buffer.from(logoSvg)).png().toBuffer()), tenant = newId(), logoKey = `${tenant}/logo/${newId()}.png`;
kv.push({ key: logoKey, value: Buffer.from(logoBytes).toString("base64"), base64: true, metadata: { mime: "image/png" } });
const logins: [string, string, string][] = [["Owner", "owner@iqra.example", pw()], ["Accountant", "accounts@iqra.example", pw()], ["Fee collector", "desk@iqra.example", pw()], ["Teacher, Class 5", "teacher@iqra.example", pw()], ["Super admin", "super@maktab.example", pw()]];
const { tenantId, userId } = await registerSchool(orm, v.registerSchema.parse({ schoolName: "Iqra Model School", address: "Street 7, Gulberg II, Lahore", phone: "042 3571 0000", email: "office@iqra.example", principalName: "Rubina Aslam", sessionName: `${year}-${year + 1}`, timezone: "Asia/Karachi", adminEmail: logins[0][1], password: logins[0][2] }), { key: logoKey, name: "logo.png", mime: "image/png", size: logoBytes.length, hash: await sha256(logoBytes) });
const db = new TenantDb(orm, tenantId);
async function as(role: string, id: string, name: string) { const [t] = await orm.select().from(s.tenants).where(eq(s.tenants.id, tenantId)), r = (await db.find(s.roles, eq(s.roles.key, role)))!; return makeCtx({ db, school: t, files: { put: async () => {}, get: async () => null }, cnicKey: vars.CNIC_KEY, user: { id, name, email: "" }, role: r, permissions: r.permissions, staffId: null }); }
let owner = await as("owner", userId, "Rubina Aslam");
const comps = await db.list(s.feeComponents), comp = (x: string) => comps.find((c) => c.name === x)!.id, methods = await db.list(s.paymentMethods), method = (x: string) => methods.find((m) => m.name === x)!.id, accounts = await db.list(s.accounts), account = (x: string) => accounts.find((a) => a.name === x)!.id;
const sess = (await db.find(s.academicSessions, eq(s.academicSessions.status, "active")))!, disc = await db.list(s.discountTypes), sib = disc.find((d) => d.kind === "sibling")!, schol = disc.find((d) => d.kind === "scholarship")!, conc = disc.find((d) => d.kind === "fixed")!;
await saveListItem(owner, "discount", sib.id, { name: sib.name, kind: "sibling", unit: "bps", value: 0, tiers: sib.tiers, componentIds: null, requiresReason: false, active: true });
await saveListItem(owner, "field", null, { target: "student", label: "Transport route", type: "dropdown", options: "Gulberg, Model Town, Garden Town", required: false, active: true });
const route = (await db.list(s.customFields))[0].id;
await saveSettings(owner, orm, { lateFee: { enabled: true, type: "fixed", value: rs(500), graceDays: 5 } }, "settings.billing");
await st.setOpening(owner, { accountId: account("Cash"), amountPaisa: rs(45_000), date: TODAY < start ? TODAY : start }); await st.setOpening(owner, { accountId: account("Bank"), amountPaisa: rs(620_000), date: start });

/* staff */
const des = await db.list(s.designations), dz = (x: string) => des.find((d) => d.name === x)!.id, people: string[] = [];
for (const [name, d, pay, meth, phone] of [["Nadia Hussain", "Teacher", 55000, "Bank transfer", "0300 4411200"], ["Farhan Qureshi", "Teacher", 52000, "Bank transfer", "0301 4411201"], ["Samina Bibi", "Teacher", 48000, "Bank transfer", "0302 4411202"], ["Usman Tariq", "Accountant", 60000, "Bank transfer", "0303 4411203"], ["Shabbir Hussain", "Driver", 34000, "Cash", "0304 4411204"], ["Zainab Bibi", "Support staff", 32000, "Cash", "0305 4411205"]] as const)
  people.push(await st.saveStaff(owner, null, v.staffSchema.parse({ name, phone, cnic: `35202-${String(1000000 + Math.floor(rnd() * 8999999))}-${1 + Math.floor(rnd() * 9)}`, designationId: dz(d), joiningDate: `${year - 2}-04-01`, salaryPaisa: rs(pay), methodId: method(meth), custom: {} })));
/* classes and packages */
const classes: { id: string; fee: number; name: string; items: { componentId: string; amountPaisa: number }[] }[] = [];
for (const [i, [name, fee]] of ([["Nursery", 13000], ["Class 1", 14500], ["Class 3", 16000], ["Class 5", 17500], ["Class 8", 19500]] as const).entries()) {
  const items = [{ componentId: comp("Monthly tuition"), amountPaisa: rs(fee) }, ...(i > 1 ? [{ componentId: comp("Computer"), amountPaisa: rs(1000) }] : [])];
  const pkg = await saveListItem(owner, "package", null, { name: `${name}, monthly`, items, active: true });
  classes.push({ name, fee, items, id: await saveClass(owner, null, v.classSchema.parse({ name, sessionId: sess.id, teacherStaffId: people[i % 3 === 0 && i ? 0 : i % 3] ?? null, feePackageId: pkg, capacity: 35, sections: i > 1 ? "Blue, Rose" : "" })) });
}
await saveClass(owner, classes[3].id, v.classSchema.parse({ name: "Class 5", sessionId: sess.id, teacherStaffId: people[0], feePackageId: (await db.get(s.classes, classes[3].id)).feePackageId, capacity: 35, sections: "Blue, Rose" }));
/* logins */
const role = async (k: string) => (await db.find(s.roles, eq(s.roles.key, k)))!.id;
for (const [k, name, i, staff] of [["accountant", "Usman Tariq", 1, people[3]], ["collector", "Hina Javed", 2, null], ["teacher", "Nadia Hussain", 3, people[0]]] as const) await createUser(owner, orm, v.userSchema.parse({ name, email: logins[i][1], password: logins[i][2], roleId: await role(k), staffId: staff }));
const uid = async (e: string) => (await orm.select().from(s.user).where(eq(s.user.email, e)))[0].id;
let acc = await as("accountant", await uid(logins[1][1]), "Usman Tariq"), desk = await as("collector", await uid(logins[2][1]), "Hina Javed");
const superId = newId(), now = new Date(Date.now());
await orm.insert(s.user).values({ id: superId, name: "Platform admin", email: logins[4][1], platformRole: "super", createdAt: now, updatedAt: now }); await orm.insert(s.account).values({ id: newId(), accountId: superId, providerId: "credential", userId: superId, password: await hashPassword(logins[4][2]), createdAt: now, updatedAt: now });
/* challan layout */
const tpl = (await db.find(s.templates, eq(s.templates.type, "challan")))!, cfg = (await latestVersion(owner, tpl.id)).config;
await saveTemplate(owner, tpl.id, { ...cfg, bankDetails: "Sample Bank, Gulberg branch\nIqra Model School\n0000 0000 0000 01 (sample)" }, tpl.name);
/* students: [father, phone, children as "name|gender|class|extra"] */
const FAMILIES: [string, string, string[]][] = [
  ["Imran Khan", "0300 1234501", ["Hamza Khan|m|4", "Ayesha Khan|f|3", "Zoya Khan|f|1"]], ["Tariq Mehmood", "0321 1234502", ["Bilal Tariq|m|4|bus", "Hira Tariq|f|2|bus"]], ["Kashif Raza", "0333 1234503", ["Ali Raza|m|3", "Sara Raza|f|0"]], ["Naveed Akhtar", "0345 1234504", ["Fatima Naveed|f|2", "Umar Naveed|m|0"]],
  ["Sajid Mahmood", "0301 1234505", ["Abdullah Sajid|m|4|scholar"]], ["Waqas Ahmed", "0302 1234506", ["Maryam Waqas|f|3|bus"]], ["Rashid Ali", "0303 1234507", ["Hassan Rashid|m|2"]], ["Asif Iqbal", "0304 1234508", ["Noor Asif|f|1"]], ["Shahid Butt", "0305 1234509", ["Daniyal Butt|m|3"]], ["Jamil Anwar", "0306 1234510", ["Iqra Jamil|f|4"]], ["Fahad Sheikh", "0307 1234511", ["Zain Sheikh|m|1"]], ["Yasir Malik", "0308 1234512", ["Eman Yasir|f|0"]], ["Adnan Siddiqui", "0309 1234513", ["Saad Adnan|m|3"]], ["Pervaiz Alam", "0310 1234514", ["Laiba Pervaiz|f|2|concession"]], ["Khalid Javed", "0311 1234515", ["Talha Khalid|m|4"]], ["Irfan Chaudhry", "0312 1234516", ["Mahnoor Irfan|f|3"]], ["Zahid Hameed", "0313 1234517", ["Usman Zahid|m|1"]], ["Nasir Abbas", "0314 1234518", ["Amna Nasir|f|0|bus"]], ["Aamir Latif", "0315 1234519", ["Haris Aamir|m|2"]], ["Babar Yousaf", "0316 1234520", ["Rida Babar|f|4"]],
];
const kids: { id: string; name: string; habit: number }[] = [];
for (const [father, phone, list] of FAMILIES) { let first = ""; const cnic = `35201-${String(2000000 + Math.floor(rnd() * 7999999))}-1`;
  for (const [k, row] of list.entries()) { const [name, g, c, extra] = row.split("|"), cl = classes[Number(c)], sections = await db.list(s.sections, { where: eq(s.sections.classId, cl.id) });
    const id = await admitStudent(owner, v.admitSchema.parse({ name, gender: g === "f" ? "female" : "male", dob: `${year - 5 - Number(c) * 2}-0${1 + Math.floor(rnd() * 8)}-1${Math.floor(rnd() * 9)}`, admissionDate: `${year}-04-0${1 + k}`, address: `House ${10 + kids.length}, ${pick(["Gulberg", "Model Town", "Garden Town"])}, Lahore`, father: { name: father, phone, cnic }, mother: {}, emergency: {}, classId: cl.id, sectionId: sections.length ? pick(sections).id : null, items: [...cl.items, ...(extra === "bus" ? [{ componentId: comp("Transport"), amountPaisa: rs(4500) }] : [])], discounts: extra === "scholar" ? [{ discountTypeId: schol.id, value: null, reason: "Top of the class last year" }] : extra === "concession" ? [{ discountTypeId: conc.id, value: null, reason: "Agreed with the principal" }] : [], custom: extra === "bus" ? { [route]: pick(["Gulberg", "Model Town"]) } : {} }));
    if (first) await linkFamily(owner, v.linkSchema.parse({ studentId: id, target: first, reason: "Same father, CNIC checked at admission" })); else first = id;
    kids.push({ id, name, habit: rnd() }); } }
/* three months of billing, payments, salaries and expenses */
const slip = async (ref: string) => { const d = await PDFDocument.create(), p = d.addPage([298, 210]), f = await d.embedFont(StandardFonts.Helvetica); p.drawText("Sample bank slip", { x: 24, y: 170, size: 16, font: f }); p.drawText(`Reference ${ref}`, { x: 24, y: 144, size: 11, font: f }); p.drawText("Made up for the demo school", { x: 24, y: 24, size: 9, font: f });
  const b = new Uint8Array(await d.save()), id = newId(), key = `${tenantId}/proof/${id}.pdf`; kv.push({ key, value: Buffer.from(b).toString("base64"), base64: true, metadata: { mime: "application/pdf" } }); await db.batch([db.insert(s.files, { id, key, kind: "proof", name: `slip-${ref}.pdf`, mime: "application/pdf", size: b.length, hash: await sha256(b), uploadedBy: acc.user.id })]); return id; };
let ref = 884100;
const cat = await db.list(s.expenseCategories), cid = (x: string) => cat.find((c) => c.name === x)!.id;
for (const [mi, m] of months.entries()) {
  const day = (d: number) => { const x = `${m}-${String(d).padStart(2, "0")}`; return x > TODAY ? null : x; }, go = async (d: number, f: (date: string) => Promise<unknown>) => { const x = day(d); if (!x) return; at(x); owner = await as("owner", userId, "Rubina Aslam"); acc = await as("accountant", acc.user.id, acc.user.name); desk = await as("collector", desk.user.id, desk.user.name); await f(x); };
  await go(1, async () => {
    const job = await createJob(acc, v.generateSchema.parse({ scope: "all", month: m, dueDate: dueDateFor(m, 10), includePrevious: true, extras: mi === 1 ? [{ label: "Exam fee", amountPaisa: rs(1500) }] : [] })); while (!(await stepJob(acc, job.id)).finished);
    const drafts = (await db.list(s.challans, { where: eq(s.challans.month, m) })).filter((c) => c.lifecycle === "DRAFT").map((c) => c.id); if (mi === 2) drafts.splice(-3); for (let i = 0; i < drafts.length; i += 10) await issueChallans(acc, drafts.slice(i, i + 10));
  });
  for (const d of [3, 5, 8, 9, 12, 16, 20]) await go(d, async (date) => { for (const [i, k] of kids.entries()) { if (i % 7 !== [3, 5, 8, 9, 12, 16, 20].indexOf(d) || k.habit > 0.93 || (mi === 2 && k.habit > 0.62) || (mi === 1 && k.habit > 0.84)) continue; const open = await openChallans(acc, k.id); if (!open.length) continue;
    const part = k.habit > 0.5 && k.habit < 0.6, amount = part ? Math.round(open[0].remainingPaisa / 20000) * 10000 : open.reduce((a, c) => a + c.remainingPaisa, 0), bank = i % 4 === 1, r = String(ref++); await recordPayment(bank ? acc : desk, v.paymentSchema.parse({ studentId: k.id, challanId: open[0].id, amountPaisa: amount, methodId: method(bank ? pick(["Bank transfer", "JazzCash", "Easypaisa"]) : "Cash"), date, reference: bank ? `TX-${r}` : null, proofFileId: bank ? await slip(r) : null })); } });
  await go(18, async () => { await runLateFees(acc); });
  const prev = mi ? months[mi - 1] : null;
  if (prev) await go(2, async (date) => { await st.prepareSalaries(acc, prev); for (const r of await db.list(s.salaryRecords, { where: eq(s.salaryRecords.month, prev) })) { const p = await db.get(s.staff, r.staffId), bank = p.methodId === method("Bank transfer"); if (mi === 1 && p.name === "Shabbir Hussain") await st.saveSalaryRecord(acc, v.salaryRecordSchema.parse({ staffId: p.id, month: prev, basicPaisa: r.basicPaisa, allowancesPaisa: rs(2000), bonusPaisa: 0, deductionsPaisa: 0, advancesPaisa: rs(5000), note: "Fuel allowance, advance taken in the month" })); if (mi === 2 && p.name === "Samina Bibi") continue; const rec = await db.get(s.salaryRecords, r.id); await st.paySalary(acc, v.salaryPaymentSchema.parse({ recordId: r.id, amountPaisa: rec.netPaisa, methodId: p.methodId, date, reference: bank ? `SAL-${ref++}` : null })); } });
  for (const [d, title, c, amount, meth] of [[4, "Electricity bill", "Electricity", 26000 + mi * 1200, "Bank transfer"], [4, "Internet", "Internet", 6500, "Bank transfer"], [6, "Board markers and registers", "Stationery", 4200 + mi * 650, "Cash"], [11, "Diesel for the van", "Transportation", 18500 + mi * 900, "Cash"], [13, ["Water pump repair", "Desk repairs", "Classroom heaters"][mi], "Repairs", [9500, 7200, 21000][mi], "Cash"], [17, "Cleaning supplies", "Cleaning", 3800, "Cash"]] as const) await go(d, async (date) => { await st.recordExpense(acc, v.expenseSchema.parse({ title, categoryId: cid(c), amountPaisa: rs(amount), date, methodId: method(meth) })); });
  await go(15, async (date) => { const cash = await db.sum(s.cashbook, s.cashbook.amountPaisa, eq(s.cashbook.accountId, account("Cash"))), move = Math.floor((cash - rs(120000)) / rs(5000)) * rs(5000); if (move > 0) await st.recordTransfer(acc, v.transferSchema.parse({ fromAccountId: account("Cash"), toAccountId: account("Bank"), amountPaisa: move, date, note: "Cash deposited in the bank" })); });
  if (mi === 1) await go(21, async () => { const [due] = await db.select({ id: s.ledger.studentId, v: sql<number>`sum(${s.ledger.amountPaisa})` }, s.ledger, { groupBy: [s.ledger.studentId], having: sql`sum(${s.ledger.amountPaisa}) > 100000` }); await adjustLedger(acc, v.adjustmentSchema.parse({ studentId: due.id, direction: "reduce", amountPaisa: rs(1000), reason: "Principal agreed to waive part of the dues" })); await changeFees(owner, v.feeChangeSchema.parse({ studentId: kids[10].id, effectiveMonth: months[2], items: [...classes[3].items, { componentId: comp("Transport"), amountPaisa: rs(5500) }], discounts: [], reason: "Moved to the longer van route" })); });
}
await saveSettings(owner, orm, { checklistDismissed: true }, "settings.checklist");
/* one payment waiting for a second person, one approved */
at(TODAY); acc = await as("accountant", acc.user.id, acc.user.name); owner = await as("owner", userId, "Rubina Aslam");
await saveSettings(owner, orm, { approvalThresholdPaisa: rs(40000) }, "settings.billing"); acc = await as("accountant", acc.user.id, acc.user.name); owner = await as("owner", userId, "Rubina Aslam");
const owing = (await db.select({ id: s.ledger.studentId, v: sql<number>`sum(${s.ledger.amountPaisa})` }, s.ledger, { groupBy: [s.ledger.studentId] })).filter((x) => x.v >= rs(40000)).slice(0, 2);
for (const [i, x] of owing.entries()) { const r = String(ref++), p = await recordPayment(acc, v.paymentSchema.parse({ studentId: x.id, amountPaisa: x.v, methodId: method("Bank transfer"), date: TODAY, reference: `TX-${r}`, proofFileId: await slip(r) })); if (i) await decidePayment(owner, p.id, true, null); }
if (!owing.length) console.log("No one owes 40,000 or more, so nothing is waiting for approval");

/* export */
mkdirSync("scripts/.out", { recursive: true });
const lit = (x: unknown) => (x === null ? "null" : typeof x === "number" ? String(x) : `'${String(x).replace(/'/g, "''")}'`), out: string[] = []; let rows = 0;
for (const t of [s.user, ...Object.values(s).filter((x) => x !== s.user)]) if (is(t, SQLiteTable)) { const name = getTableName(t), all = (await d1.prepare(`select * from "${name}"`).all()).results; for (const r of all) { rows++; out.push(`insert into "${name}" (${Object.keys(r).map((k) => `"${k}"`).join(",")}) values (${Object.values(r).map(lit).join(",")});`); } }
// The guards would treat restored history as live edits, so they are lifted for the load and put back by the same file.
const guards = readFileSync("migrations/0001_guards.sql", "utf8").split("--> statement-breakpoint").map((q) => q.trim()).filter((q) => /create trigger/i.test(q)), names = guards.map((q) => /create trigger\s+(?:if not exists\s+)?["`]?(\w+)/i.exec(q)![1]);
writeFileSync("scripts/.out/seed.sql", [...names.map((x) => `drop trigger ${x};`), ...out, ...guards.map((q) => (q.endsWith(";") ? q : `${q};`))].join("\n")); writeFileSync("scripts/.out/kv.json", JSON.stringify(kv));
writeFileSync("scripts/.out/logins.md", `# Demo logins\n\nNot committed. Made again on every seed.\n\n| Role | Email | Password |\n| --- | --- | --- |\n${logins.map((l) => `| ${l.join(" | ")} |`).join("\n")}\n`, { mode: 0o600 });
console.log(`${rows} rows, ${kids.length} students, ${kv.length} files. Logins are in scripts/.out/logins.md. Latest month ${monthOf(TODAY)}.`);
await close(); process.exit(0);
