import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { eq, getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as s from "@/server/db/schema";
import { TenantDb } from "@/server/db/tenant-db";
import { issueChallans, updateDraft, voidChallan, recordPrint } from "@/server/services/challans";
import { reversePayment } from "@/server/services/payments";
import { latestVersion, saveTemplate } from "@/server/services/templates";
import { platformSchools } from "@/server/services/schools";
import { createUser, saveRole } from "@/server/services/config";
import { slipPages } from "@/server/documents";
import { recordExpense, recordTransfer, saveStaff, saveSalaryRecord, prepareSalaries, paySalary, setOpening, reverseSalary, reverseExpense } from "@/server/services/staff";
import { cashbookEntries, dashboard, recovery, statement } from "@/server/services/reports";
import { rollover } from "@/server/services/rollover";
import { admitStudent, changeFees, guardiansOf, linkFamily, matchGuardians, searchStudents, setStudentStatus, studentFor } from "@/server/services/students";
import { admit, issued, openDb, pay, proof, school, type School } from "./helpers";

let db: Awaited<ReturnType<typeof openDb>>, a: School, b: School, sa: string, sb: string;
beforeAll(async () => { db = await openDb(); a = await school(db.orm, "School A"); b = await school(db.orm, "School B"); sa = await admit(a); sb = await admit(b, { name: "Bilal B" }); });
afterAll(() => db.close());

describe("tenant isolation", () => {
  it("every school table has tenant_id", () => {
    const platform = ["user", "session", "account", "verification", "rate_limit", "tenants"];
    for (const t of Object.values(s)) if (is(t, SQLiteTable) && !platform.includes(getTableName(t))) expect(Object.keys(getTableColumns(t)), getTableName(t)).toContain("tenantId");
  });
  it("cannot be built without a tenant", () => { expect(() => new TenantDb(db.orm, "")).toThrow(); });
  it("queries the database only through the data layer", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
    const allowed = ["src/server/db/tenant-db.ts", "src/server/services/schools.ts", "src/server/services/config.ts", "src/server/request.ts"];
    for (const f of walk("src").filter((x) => /\.tsx?$/.test(x) && !allowed.includes(x))) expect(readFileSync(f, "utf8"), f).not.toMatch(/\borm\s*\.\s*(select|insert|update|delete|run|all)\b|\.prepare\(/);
  });
  it("keeps tables out of pages and components", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
    for (const f of [...walk("src/app"), ...walk("src/components")].filter((x) => /\.tsx$/.test(x))) expect(readFileSync(f, "utf8"), f).not.toMatch(/from "drizzle-orm|import (?!type)[^;]*from "@\/server\/db\/|\bc\.db\./);
  });
  it("hides and protects another school's students, challans and payments", async () => {
    const c = await issued(b, sb), p = await pay(b, b.owner, { studentId: sb, challanId: c.id, amountPaisa: 1000 }), A = a.owner;
    await expect(studentFor(A, sb)).rejects.toThrow(/not found/); expect((await searchStudents(A, { q: "Bilal" })).total).toBe(0); expect(await guardiansOf(A, sb)).toEqual([]);
    expect((await matchGuardians(A, { cnic: "3520212345671" })).every((m) => m.studentId === sa)).toBe(true);
    await expect(linkFamily(A, { studentId: sa, target: sb, reason: "Attack" })).rejects.toThrow(/No student/); await expect(setStudentStatus(A, sb, "inactive", "Attack")).rejects.toThrow(/not found/);
    await expect(changeFees(A, { studentId: sb, effectiveMonth: "2027-01", items: [], discounts: [], reason: "Attack" })).rejects.toThrow(/not found/);
    expect(await issueChallans(A, [c.id])).toBe(0); await expect(voidChallan(A, { challanId: c.id, reason: "Attack", reissue: false })).rejects.toThrow(/not found/); await expect(reversePayment(A, p.id, "Attack")).rejects.toThrow(/not found/);
    await expect(pay(a, A, { studentId: sb, challanId: c.id, amountPaisa: 100 })).rejects.toThrow(/not found/); await recordPrint(A, [c.id]); expect(await b.owner.db.count(s.challanPrints)).toBe(0);
    await A.db.batch([A.db.update(s.students, { name: "Hacked" }, eq(s.students.id, sb))]); expect((await b.owner.db.get(s.students, sb)).name).toBe("Bilal B");
  });
  it("cannot smuggle a tenant id through values", async () => {
    await a.owner.db.batch([a.owner.db.insert(s.designations, { id: "smuggle", name: "X", tenantId: b.tenantId } as never), a.owner.db.update(s.designations, { name: "Y", tenantId: b.tenantId } as never, eq(s.designations.id, "smuggle"))]);
    expect((await a.owner.db.get(s.designations, "smuggle")).tenantId).toBe(a.tenantId);
  });
  it("isolates templates", async () => {
    const t = (await b.owner.db.list(s.templates))[0], v = await latestVersion(b.owner, t.id);
    await expect(latestVersion(a.owner, t.id)).rejects.toThrow(/not found/); await expect(saveTemplate(a.owner, t.id, v.config, "Hacked")).rejects.toThrow(/not found/);
    const c = await issued(a, sa).catch(() => null); if (c) await expect(updateDraft(a.owner, { challanId: c.id, dueDate: "2026-12-25", templateId: t.id, includePrevious: true, notes: null, lines: c.lines, discounts: [] })).rejects.toThrow();
  });
  it("isolates uploads", async () => {
    const f = await proof(b.owner); expect(await a.owner.db.find(s.files, eq(s.files.id, f))).toBeNull();
    const sx = await admit(a, { name: "Upload" }), c = await issued(a, sx); await expect(pay(a, a.owner, { studentId: sx, challanId: c.id, amountPaisa: 100, methodId: a.method("Online"), reference: "R1", proofFileId: f })).rejects.toThrow(/not found/);
  });
  it("isolates exports and reports", async () => {
    await setOpening(b.owner, { accountId: (await b.owner.db.list(s.accounts))[0].id, amountPaisa: 777, date: "2026-12-01" });
    expect((await recovery(a.owner)).rows.some((r) => r.id === sb)).toBe(false); expect((await cashbookEntries(a.owner, "2026-01-01", "2026-12-31")).length).toBe(0);
    expect((await statement(a.owner, "2026-12-01", "2026-12-31")).accounts.every((x) => x.closingPaisa === 0)).toBe(true); expect((await dashboard(a.owner)).recent.every((r) => r.tenantId === a.tenantId)).toBe(true);
  });
  it("platform reporting carries no financial fields", async () => { for (const k of Object.keys((await platformSchools(db.orm))[0])) expect(k).not.toMatch(/paisa|amount|balance|fee/i); });
});
describe("roles", () => {
  it("blocks what each role may not do, on the server", async () => {
    const col = await a.as("collector"), tea = await a.as("teacher"), acc = await a.as("accountant");
    for (const c of [col, tea]) { await expect(changeFees(c, { studentId: sa, effectiveMonth: "2027-01", items: [], discounts: [], reason: "xxx" })).rejects.toThrow(/role/); await expect(recovery(c)).rejects.toThrow(/role/); await expect(recordTransfer(c, { fromAccountId: "x", toAccountId: null, amountPaisa: 1, date: "2026-12-01", note: "x" })).rejects.toThrow(/role/); }
    const t = (await a.owner.db.list(s.templates))[0]; await expect(saveTemplate(acc, t.id, (await latestVersion(a.owner, t.id)).config, "x")).rejects.toThrow(/role/);
  });
  it("shows a teacher only their own class, never financial data", async () => {
    const staffId = await saveStaff(a.owner, null, { name: "Teacher", photoKey: null, phone: null, cnic: null, designationId: null, joiningDate: "2026-04-01", salaryPaisa: 100, methodId: null, status: "active", payItems: [], newDesignation: null, custom: {} }), t = await a.as("teacher", "t1", staffId);
    expect((await searchStudents(t, {})).total).toBe(0); await expect(studentFor(t, sa)).rejects.toThrow(/not found/);
    await a.owner.db.batch([a.owner.db.update(s.classes, { teacherStaffId: staffId }, eq(s.classes.id, a.classId))]); expect((await searchStudents(t, {})).total).toBeGreaterThan(0);
    const d = await dashboard(t); expect(d.st).toBeNull(); expect(d.trend).toBeNull();
    const role = (await a.owner.db.find(s.roles, eq(s.roles.key, "teacher")))!; await saveRole(a.owner, role.id, { name: "Teacher", permissions: ["students.view", "reports.view", "payments.reverse"] }); expect((await a.owner.db.get(s.roles, role.id)).permissions).toEqual(["students.view"]);
  });
  it("masks CNICs without the permission", async () => { expect((await guardiansOf(a.owner, sa))[0].cnic).toBe("35202-1234567-1"); expect((await guardiansOf(await a.as("collector"), sa))[0].cnic).toMatch(/^•••••-•••\d{3}-\d$/); });
  it("creates logins inside the owner's school only", async () => {
    const foreign = (await b.owner.db.find(s.roles, eq(s.roles.key, "owner")))!; await expect(createUser(a.owner, db.orm, { name: "X", email: "x@example.com", password: "long enough pass", roleId: foreign.id, staffId: null })).rejects.toThrow(/not found/);
  });
});
describe("cashbook, salaries and statement", () => {
  it("adds up from entries, with salaries apart from expenses", async () => {
    const h = await school(db.orm, "Books"), o = h.owner, st = await admit(h), [cash, bank] = await o.db.list(s.accounts, { orderBy: s.accounts.sortOrder }), cat = (await o.db.list(s.expenseCategories))[0];
    await setOpening(o, { accountId: cash.id, amountPaisa: 1_000_000, date: "2026-11-30" }); await expect(setOpening(o, { accountId: cash.id, amountPaisa: 1, date: "2026-11-30" })).rejects.toThrow(/already/);
    const c = await issued(h, st); await pay(h, o, { studentId: st, challanId: c.id, amountPaisa: 200000 });
    const e = await recordExpense(o, { title: "Bill", categoryId: cat.id, amountPaisa: 50000, date: "2026-12-10", methodId: h.method("Cash"), description: null, receiptFileId: null }), e2 = await recordExpense(o, { title: "Oops", categoryId: cat.id, amountPaisa: 9900, date: "2026-12-10", methodId: h.method("Cash"), description: null, receiptFileId: null }); await reverseExpense(o, e2, "Duplicate");
    await saveStaff(o, null, { name: "Sana", photoKey: null, phone: null, cnic: null, designationId: null, joiningDate: "2026-04-01", salaryPaisa: 300000, methodId: null, status: "active", payItems: [], newDesignation: null, custom: {} }); await prepareSalaries(o, "2026-12"); await expect(prepareSalaries(o, "2026-12")).rejects.toThrow(/already/);
    const rec = (await o.db.list(s.salaryRecords))[0], pay1 = { recordId: rec.id, methodId: h.method("Cash"), date: "2026-12-12", reference: null }; await paySalary(o, { ...pay1, amountPaisa: 100000 }); await expect(paySalary(o, { ...pay1, amountPaisa: 200001 })).rejects.toThrow(/pending/); const v = await paySalary(o, { ...pay1, amountPaisa: 200000 }); await reverseSalary(o, v, "Wrong person");
    await recordTransfer(o, { fromAccountId: cash.id, toAccountId: bank.id, amountPaisa: 300000, date: "2026-12-14", note: "Deposit" });
    const r = await statement(o, "2026-12-01", "2026-12-31");
    expect(r).toMatchObject({ billedPaisa: 450000, receivedPaisa: 200000, outstandingPaisa: 250000, partialPaisa: 200000, partialCount: 1, salariesPaidPaisa: 100000, salariesPendingPaisa: 200000, expensesPaisa: 50000, netPaisa: 50000 });
    expect(r.accounts.map((x) => [x.openingPaisa, x.closingPaisa])).toEqual([[1_000_000, 750000], [0, 300000]]); expect(e).toBeTruthy();
  });
});
describe("salary slips", () => {
  const person = { name: "Sana", photoKey: null, phone: null, cnic: null, designationId: null, joiningDate: "2026-04-01", salaryPaisa: 5_000_000, methodId: null, status: "active" as const, payItems: [{ label: "House rent", kind: "add" as const, amountPaisa: 500_000 }, { label: "Income tax", kind: "less" as const, amountPaisa: 100_000 }], newDesignation: null, custom: {} };
  it("makes every missing slip with one command, from salary, allowances and deductions", async () => {
    const h = await school(db.orm, "Slips"), o = h.owner, a = await saveStaff(o, null, { ...person, designationId: "other", newDesignation: "Librarian" }), b = await saveStaff(o, null, { ...person, name: "Bilal", designationId: "other", newDesignation: "librarian", payItems: [] });
    expect((await o.db.list(s.designations)).filter((d) => /librarian/i.test(d.name))).toHaveLength(1); await expect(prepareSalaries(o, "2027-01")).rejects.toThrow(/from 1 Jan 2027/); await expect(prepareSalaries(await h.as("teacher", "t9", a), "2026-12")).rejects.toThrow();
    expect(await prepareSalaries(o, "2026-12")).toBe(2); await saveStaff(o, null, { ...person, name: "Late", joiningDate: "2026-12-05" }); expect(await prepareSalaries(o, "2026-12")).toBe(1);
    const rows = await o.db.list(s.salaryRecords), of = (id: string) => rows.find((r) => r.staffId === id)!; expect(rows).toHaveLength(3); expect(of(a)).toMatchObject({ allowancesPaisa: 500_000, deductionsPaisa: 100_000, netPaisa: 5_400_000, designation: "Librarian" }); expect(of(b).netPaisa).toBe(5_000_000);
    const draw = async () => JSON.stringify((await slipPages(o, [of(a).id])).pages); expect(await draw()).toMatch(/Income tax/); expect(await draw()).toMatch(/Not paid yet/);
    await saveSalaryRecord(o, { staffId: a, month: "2026-12", basicPaisa: 5_000_000, payItems: person.payItems, bonusPaisa: 200_000, advancesPaisa: 100_000, note: null }); await paySalary(o, { recordId: of(a).id, amountPaisa: 5_500_000, methodId: h.method("Cash"), date: "2026-12-12", reference: null });
    expect(await draw()).toMatch(/Paid in full/); await expect(saveSalaryRecord(o, { staffId: a, month: "2026-12", basicPaisa: 1, payItems: [], bonusPaisa: 0, advancesPaisa: 0, note: null })).rejects.toThrow(/already paid/);
    const other = await school(db.orm, "Not mine"); await expect(slipPages(other.owner, [of(a).id])).rejects.toThrow(/not found/);
  });
  it("refuses deductions larger than the salary", async () => { const h = await school(db.orm, "Minus"); await expect(saveStaff(h.owner, null, { ...person, salaryPaisa: 100, payItems: [{ label: "Tax", kind: "less", amountPaisa: 101 }] })).rejects.toThrow(/more than the salary/); });
});
describe("rollover", () => {
  it("promotes, carries balances and closes the session", async () => {
    const h = await school(db.orm, "Roll"), o = h.owner, one = await admit(h), two = await admit(h, { name: "Repeat" }); await issued(h, one);
    const input = { name: "2027-2028", startsOn: "2027-04-01", endsOn: "2028-03-31", mapping: [{ classId: h.classId, toClassId: "graduate" }], repeatStudentIds: [two], reason: "Year end" };
    const r = await rollover(o, input); expect(r).toMatchObject({ graduated: 1, repeated: 1 });
    const st = await o.db.get(s.students, two); expect(st.sessionId).toBe(r.sessionId); expect((await o.db.get(s.academicSessions, h.sess.id)).status).toBe("closed"); expect((await o.db.get(s.students, one)).status).toBe("graduated");
    expect(await o.db.sum(s.ledger, s.ledger.amountPaisa, eq(s.ledger.studentId, one))).toBe(450000);
    await expect(admitStudent(o, { classId: h.classId } as never)).rejects.toThrow();
  });
  it("moves a balance as two entries that cancel", async () => {
    const h = await school(db.orm, "Roll2"), o = h.owner, x = await admit(h); await issued(h, x);
    const r = await rollover(o, { name: "2027-2028", startsOn: "2027-04-01", endsOn: "2028-03-31", mapping: [{ classId: h.classId, toClassId: h.classId }], repeatStudentIds: [], reason: "Year end" });
    expect(await o.db.sum(s.ledger, s.ledger.amountPaisa, eq(s.ledger.sessionId, h.sess.id))).toBe(0); expect(await o.db.sum(s.ledger, s.ledger.amountPaisa, eq(s.ledger.sessionId, r.sessionId))).toBe(450000);
  });
});
