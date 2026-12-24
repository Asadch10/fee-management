import { createHash } from "node:crypto";
import { DEFAULT_CONFIGS } from "@/lib/docs/config";
import { sampleChallan } from "@/lib/docs/sample";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Orm } from "@/server/db/tenant-db";
import { balances, changeDueDate, changeDueDates, issueChallans, lateFeeCandidates, paidByChallan, recordPrint, runLateFees, updateDraft, voidChallan } from "@/server/services/challans";
import { adjustLedger, decidePayment, reversePayment } from "@/server/services/payments";
import { saveTemplate, latestVersion } from "@/server/services/templates";
import { saveSettings, saveWaysToPay } from "@/server/services/config";
import { changeFees, linkFamily, unlinkFamily } from "@/server/services/students";
import { challanPages } from "@/server/documents";
import { waysToPaySchema } from "@/schemas";
import { layoutChallan } from "@/lib/docs/layout";
import { renderPdf } from "@/lib/docs/pdf";
import { challanStatus } from "@/lib/fees";
import { admit, generate, issued, openDb, pay, proof, school, type School } from "./helpers";

let db: Awaited<ReturnType<typeof openDb>>, orm: Orm, h: School, st: string;
beforeAll(async () => { db = await openDb(); orm = db.orm; });
afterAll(() => db.close());
beforeEach(async () => { h = await school(orm); st = await admit(h); });
const bal = async (id = st) => (await balances(h.owner, [id])).get(id) ?? 0;
const status = async (id: string) => challanStatus(await h.owner.db.get(s.challans, id), (await paidByChallan(h.owner, [id])).get(id) ?? 0, h.owner.today);

describe("challans", () => {
  it("never generates a second challan for the same student and month", async () => {
    expect((await generate(h)).created).toBe(1);
    const again = await generate(h); expect(again.created).toBe(0); expect(again.skipped[0].reason).toMatch(/Already/);
    const c = (await h.owner.db.list(s.challans))[0];
    await expect(h.owner.db.batch([h.owner.db.insert(s.challans, { ...c, id: "dup" })])).rejects.toThrow(/UNIQUE/i);
  });
  it("numbers issued challans in order with no duplicates under concurrency", async () => {
    for (let i = 0; i < 5; i++) await admit(h, { name: `Child ${i}` });
    await generate(h); const ids = (await h.owner.db.list(s.challans)).map((c) => c.id);
    await Promise.all(ids.map((id) => issueChallans(h.owner, [id])));
    expect((await h.owner.db.list(s.challans)).map((c) => c.number).sort()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `CH-2026-000${n}`));
  });
  it("issuing twice posts one charge", async () => { const c = await issued(h, st); expect(await issueChallans(h.owner, [c.id])).toBe(0); expect(await bal()).toBe(450000); });
  it("edits drafts, and freezes issued ones in the service and in the database", async () => {
    await generate(h); const d = (await h.owner.db.list(s.challans))[0], edit = { challanId: d.id, dueDate: "2026-12-25", templateId: d.templateId, includePrevious: true, notes: null, lines: [{ componentId: null, label: "Tuition", glLabel: "T", amountPaisa: 500000 }], discounts: [] };
    await updateDraft(h.owner, edit); await issueChallans(h.owner, [d.id]); expect(await bal()).toBe(500000);
    await expect(updateDraft(h.owner, edit)).rejects.toThrow(/Void it/);
    for (const q of ["net_paisa = 1", "snapshot = '{}'", "number = 'X'", "lines = '[]'", "lifecycle = 'DRAFT'"]) await expect(db.d1.prepare(`update challans set ${q} where id = ?`).bind(d.id).run()).rejects.toThrow(/never changes/);
    await expect(db.d1.prepare("delete from challans where id = ?").bind(d.id).run()).rejects.toThrow(/never deleted/);
  });
  it("reprints match the original after the school, student and template all change", async () => {
    const c = await issued(h, st), v = await h.owner.db.get(s.templateVersions, c.templateVersionId!), first = JSON.stringify(layoutChallan(v.config, c.snapshot!, c.number!));
    await saveTemplate(h.owner, c.templateId, { ...v.config, title: "Changed", accent: "#8a2f2b" }, "New name");
    await orm.update(s.tenants).set({ name: "Renamed" }).where(eq(s.tenants.id, h.tenantId)); await h.owner.db.batch([h.owner.db.update(s.students, { name: "Renamed" }, eq(s.students.id, st))]);
    const c2 = await h.owner.db.get(s.challans, c.id), v2 = await h.owner.db.get(s.templateVersions, c2.templateVersionId!);
    expect(JSON.stringify(layoutChallan(v2.config, c2.snapshot!, c2.number!))).toBe(first); expect((await latestVersion(h.owner, c.templateId)).version).toBe(2);
    expect([...(await recordPrint(h.owner, [c.id]))]).toEqual([]); expect([...(await recordPrint(h.owner, [c.id]))]).toEqual([c.id]);
    expect(JSON.stringify(layoutChallan(v2.config, c2.snapshot!, c2.number!, { duplicate: true }))).toContain("Duplicate");
    expect((await renderPdf(layoutChallan(v2.config, c2.snapshot!, c2.number!), async () => null, "x")).slice(0, 4)).toEqual(new Uint8Array([37, 80, 68, 70]));
  });
  it("prints challans from before the redesign exactly as they were", async () => {
    const { design: _d, blocks: _b, pay: _p, words: _w, ...old } = DEFAULT_CONFIGS.challan, snap = sampleChallan({ name: "Iqra Model School", address: "Street 7, Gulberg, Lahore", phone: "042 3571 0000", email: "", logoKey: "a/logo/b.png", signatureKey: null });
    expect(createHash("sha256").update(JSON.stringify(layoutChallan({ ...old, instructions: "Pay at the school office or by bank transfer before the due date. Bring this challan with you." }, snap, "CH-1"))).digest("hex")).toBe("c688f6edd07deb566b3a933efeb95f0e14e080a6e536013bd8cc263a789505d0");
  });
  it("prints the current QR code and WhatsApp number on challans already issued, and leaves the rest alone", async () => {
    const o = h.owner, key = (n: string) => `${h.tenantId}/qr/${n}.png`, again = async () => h.as("owner"), save = async (x: object) => saveWaysToPay(await again(), orm, waysToPaySchema.parse({ online: true, qrKey: null, show: false, whatsapp: "", ...x }));
    await expect(save({ show: true })).rejects.toThrow(/Upload the QR code first/); await expect(save({ qrKey: "someone-else/qr/x.png", show: true })).rejects.toThrow(/Upload the QR code again/);
    await o.db.batch(["one", "two"].map((n) => o.db.insert(s.files, { id: `${h.tenantId}-${n}`, key: key(n), kind: "qr", name: "qr.png", mime: "image/png", size: 1, hash: n, uploadedBy: "u" })));
    // Issued before there was a QR code, on the layout from before the redesign.
    const t = (await o.db.list(s.templates, { where: eq(s.templates.type, "challan") }))[0], { design: _d, blocks: _b, pay: _p, words: _w, ...old } = DEFAULT_CONFIGS.challan; await saveTemplate(o, t.id, old, t.name);
    const c = await issued(h, st), row = JSON.stringify(await o.db.get(s.challans, c.id)), shown = async () => JSON.stringify((await challanPages(await again(), [c.id])).pages), before = await shown(); expect(before).not.toContain("Scan the QR code"); expect(new Set((await challanPages(await again(), [c.id])).pages.flatMap((p) => p.items.flatMap((i) => (i.t === "text" ? [i.pt] : [])))).size).toBeLessThanOrEqual(3);
    await save({ qrKey: key("one"), show: true, whatsapp: "0300 1112223" }); const a = await shown(); for (const x of ["Pay cash at the school accounts office", "Scan the QR code", "0300 1112223", key("one"), c.number!, "4,500"]) expect(a).toContain(x);
    await save({ qrKey: key("two"), show: true, whatsapp: "0300 9999999" }); const b = await shown(); expect(b).toContain(key("two")); expect(b).toContain("0300 9999999"); expect(b).not.toContain(key("one")); expect(b).not.toContain("0300 1112223");
    await save({ online: false, qrKey: key("two"), show: true, whatsapp: "0300 9999999" }); expect(await shown()).toBe(before);
    expect(JSON.stringify(await o.db.get(s.challans, c.id))).toBe(row);
    await expect(pay(h, o, { studentId: st, challanId: c.id, amountPaisa: 1000, methodId: h.method("Online"), reference: "X" })).rejects.toThrow(/archived/);
    await save({ qrKey: key("two"), show: true }); await voidChallan(await again(), { challanId: c.id, reason: "Wrong fee", reissue: false }); expect(await shown()).not.toContain(key("two"));
  });
  it("moves the due dates of a whole class or the chosen challans, and leaves paid and draft ones alone", async () => {
    const h = await school(db.orm, "Many dates"), o = h.owner, a = await admit(h), b = await admit(h), d = await admit(h), ca = await issued(h, a), cb = await issued(h, b); await pay(h, o, { studentId: b, challanId: cb.id, amountPaisa: 450000, methodId: h.method("Cash") });
    const due = async (id: string) => (await o.db.get(s.challans, id)).dueDate, i = { ids: [] as string[], month: "2026-12", classId: h.classId, dueDate: "2027-01-05" }, was = await due(ca.id);
    await expect(changeDueDates(await h.as("teacher"), i)).rejects.toThrow(); await expect(changeDueDates(o, { ...i, dueDate: "2026-01-01" })).rejects.toThrow(/today or a later/); await expect(changeDueDates(o, { ...i, classId: "nobody" })).rejects.toThrow();
    expect(await changeDueDates(o, i)).toBe((await o.db.list(s.challans)).filter((c) => c.lifecycle === "ISSUED" && c.dueDate === "2027-01-05").length); expect(await due(ca.id)).toBe("2027-01-05"); expect(await due(cb.id)).toBe(was);
    await expect(changeDueDates(o, i)).rejects.toThrow(/already have/); expect(await changeDueDates(o, { ...i, ids: [ca.id, cb.id], classId: null, dueDate: "2027-01-20" })).toBe(1); await expect(changeDueDates(o, { ...i, ids: [cb.id] })).rejects.toThrow(/no unpaid/);
    const other = await school(db.orm, "Next door"); await expect(changeDueDates(other.owner, { ...i, ids: [ca.id] })).rejects.toThrow(/no unpaid/); expect(d).toBeTruthy();
  });
  it("moves the due date of an unpaid challan, on paper and in status and late fees, and nothing else", async () => {
    await saveSettings(h.owner, orm, { lateFee: { enabled: true, type: "fixed", value: 20000, graceDays: 0 } }, "settings.billing"); const o = await h.as("owner"), c = await issued(h, st), later = await h.as("owner"); later.today = "2026-12-28";
    expect(challanStatus(c, 0, later.today)).toBe("OVERDUE"); expect((await lateFeeCandidates(later)).length).toBe(1);
    await expect(changeDueDate(later, { challanId: c.id, dueDate: "2026-12-27" })).rejects.toThrow(/today or a later/); await expect(changeDueDate(await h.as("teacher"), { challanId: c.id, dueDate: "2027-01-05" })).rejects.toThrow();
    await changeDueDate(later, { challanId: c.id, dueDate: "2027-01-05" }); const n = await o.db.get(s.challans, c.id); expect(challanStatus(n, 0, later.today)).toBe("UNPAID"); expect(await lateFeeCandidates(later)).toEqual([]);
    expect({ ...n, dueDate: c.dueDate }).toEqual(c); const text = JSON.stringify((await challanPages(later, [c.id])).pages); expect(text).toContain("5 Jan 2027"); expect(text).not.toContain("20 Dec 2026");
    await pay(h, o, { studentId: st, challanId: c.id, amountPaisa: 450000, methodId: h.method("Cash") }); await expect(changeDueDate(later, { challanId: c.id, dueDate: "2027-02-01" })).rejects.toThrow(/already paid/);
    const d = await admit(h, { name: "Void Me" }); await generate(h); const v = (await o.db.list(s.challans, { where: eq(s.challans.studentId, d) }))[0]; await issueChallans(o, [v.id]); await voidChallan(o, { challanId: v.id, reason: "Wrong", reissue: false });
    await expect(changeDueDate(later, { challanId: v.id, dueDate: "2027-02-01" })).rejects.toThrow(/void/); await expect(db.d1.prepare("update challans set due_date = '2030-01-01' where id = ?").bind(v.id).run()).rejects.toThrow(/never changes/);
  });
  it("voids and reissues with a new number, leaving the original alone", async () => {
    const c = await issued(h, st), next = await voidChallan(h.owner, { challanId: c.id, reason: "Wrong fee", reissue: true });
    expect(await bal()).toBe(0); await issueChallans(h.owner, [next!]);
    const [a, b] = [await h.owner.db.get(s.challans, c.id), await h.owner.db.get(s.challans, next!)];
    expect(a.lifecycle).toBe("VOID"); expect(a.snapshot).toEqual(c.snapshot); expect(b.number).not.toBe(a.number); expect(await bal()).toBe(450000);
  });
  it("carries the previous balance on the challan without billing it twice", async () => {
    await issued(h, st, { month: "2026-11", dueDate: "2026-11-10" }); const c = await issued(h, st);
    expect(c.snapshot!.previousPaisa).toBe(450000); expect(c.snapshot!.totalPaisa).toBe(900000); expect(await bal()).toBe(900000);
  });
});
describe("payments", () => {
  it("derives status from partial and multiple payments", async () => {
    const c = await issued(h, st); expect(await status(c.id)).toBe("UNPAID");
    await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 100000 }); expect(await status(c.id)).toBe("PARTIAL"); expect(await bal()).toBe(350000);
    await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 200000 }); await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 150000 });
    expect(await status(c.id)).toBe("PAID"); expect(await bal()).toBe(0); expect(await h.owner.db.sum(s.cashbook, s.cashbook.amountPaisa)).toBe(450000);
    await expect(pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 1 })).rejects.toThrow(/owes nothing/);
  });
  it("has no way to become paid without a payment", async () => {
    const c = await issued(h, st);
    await expect(h.owner.db.batch([h.owner.db.insert(s.allocations, { id: "x", paymentId: "none", challanId: c.id, amountPaisa: 450000 })])).rejects.toThrow();
    await expect(h.owner.db.batch([h.owner.db.insert(s.ledger, { id: "x", studentId: st, sessionId: h.sess.id, type: "PAYMENT", kind: "payment", amountPaisa: -450000, paymentId: "none", onceKey: "x", month: "2026-12", date: "2026-12-15", note: "", userId: "u" })])).rejects.toThrow();
    await adjustLedger(h.owner, { studentId: st, direction: "reduce", amountPaisa: 450000, reason: "Waiver" }); expect(await status(c.id)).toBe("UNPAID");
  });
  it("requires proof to mark as paid, even in cash", async () => {
    const c = await issued(h, st); await expect(pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 450000, manual: true })).rejects.toThrow(/proof/);
    await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 450000, manual: true, proofFileId: await proof(h.owner) }); expect(await status(c.id)).toBe("PAID");
  });
  it("needs reference and proof for bank methods and rejects a reused reference", async () => {
    const c = await issued(h, st), base = { studentId: st, challanId: c.id, amountPaisa: 1000, methodId: h.method("Online") };
    await expect(pay(h, h.owner, base)).rejects.toThrow(/reference/); await expect(pay(h, h.owner, { ...base, reference: "TX1" })).rejects.toThrow(/proof/);
    await pay(h, h.owner, { ...base, reference: "TX1", proofFileId: await proof(h.owner) }); await expect(pay(h, h.owner, { ...base, reference: "TX1", proofFileId: await proof(h.owner) })).rejects.toThrow(/already used/);
  });
  it("sends large payments to a different approver and posts nothing until then", async () => {
    const big = await admit(h, { name: "Big", items: [{ componentId: h.comp("Monthly tuition"), amountPaisa: 6_000_000 }] }), c = await issued(h, big), acc = await h.as("accountant");
    await expect(pay(h, await h.as("collector"), { studentId: big, challanId: c.id, amountPaisa: 6_000_000 })).rejects.toThrow(/role/);
    const p = await pay(h, acc, { studentId: big, challanId: c.id, amountPaisa: 6_000_000 }); expect(p.state).toBe("PENDING"); expect(await status(c.id)).toBe("UNPAID"); expect(await bal(big)).toBe(6_000_000);
    await expect(decidePayment(acc, p.id, true, null)).rejects.toThrow(/cannot approve/); await expect(voidChallan(h.owner, { challanId: c.id, reason: "test", reissue: false })).rejects.toThrow(/waiting/);
    await decidePayment(h.owner, p.id, true, null); expect(await status(c.id)).toBe("PAID"); expect((await h.owner.db.get(s.payments, p.id)).receiptNo).toBe("RCPT-2026-0001");
    await expect(decidePayment(await h.as("accountant"), p.id, true, null)).rejects.toThrow(/already decided/);
  });
  it("a race between approve and reject has one winner", async () => {
    const big = await admit(h, { name: "Big", items: [{ componentId: h.comp("Monthly tuition"), amountPaisa: 6_000_000 }] }), c = await issued(h, big), p = await pay(h, await h.as("accountant"), { studentId: big, challanId: c.id, amountPaisa: 6_000_000 });
    await Promise.allSettled([decidePayment(h.owner, p.id, true, null), decidePayment(h.owner, p.id, false, "No"), decidePayment(h.owner, p.id, true, null)]);
    const state = (await h.owner.db.get(s.payments, p.id)).state; expect(await bal(big)).toBe(state === "POSTED" ? 0 : 6_000_000); expect(await h.owner.db.count(s.ledger, eq(s.ledger.paymentId, p.id))).toBe(state === "POSTED" ? 1 : 0);
  });
  it("two payments racing for the same balance cannot overpay", async () => {
    const c = await issued(h, st), r = await Promise.allSettled([1, 2, 3].map(() => pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 300000 })));
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1); expect(await bal()).toBe(150000); expect(await h.owner.db.sum(s.cashbook, s.cashbook.amountPaisa)).toBe(300000);
  });
  it("reverses once, restores the balance and keeps the original", async () => {
    const c = await issued(h, st), p = await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 450000 });
    await expect(reversePayment(await h.as("collector"), p.id, "Bounced")).rejects.toThrow(/role/); await reversePayment(h.owner, p.id, "Bounced");
    expect(await status(c.id)).toBe("UNPAID"); expect(await bal()).toBe(450000); expect(await h.owner.db.sum(s.cashbook, s.cashbook.amountPaisa)).toBe(0);
    expect((await h.owner.db.get(s.payments, p.id)).receiptNo).toBeTruthy(); await expect(reversePayment(h.owner, p.id, "Again")).rejects.toThrow(/posted/);
  });
  it("writes nothing when any part of the batch fails", async () => {
    const c = await issued(h, st), count = async () => [await h.owner.db.count(s.payments), await h.owner.db.count(s.ledger), await h.owner.db.count(s.cashbook), await h.owner.db.sum(s.counters, s.counters.value)], before = await count();
    const n = h.owner.db.number("receipt", "RCPT-{NNNN}", "2026-12-15");
    await expect(h.owner.db.batch([n.take, h.owner.db.insert(s.ledger, { id: "x", studentId: st, sessionId: h.sess.id, type: "CHARGE", kind: "challan", amountPaisa: 1, challanId: c.id, onceKey: "z", month: "2026-12", date: "2026-12-15", note: "", userId: "u" })])).rejects.toThrow();
    expect(await count()).toEqual(before);
  });
  it("settles the chosen challan first, then the oldest", async () => {
    const nov = await issued(h, st, { month: "2026-11", dueDate: "2026-11-10" }), dec = await issued(h, st);
    await pay(h, h.owner, { studentId: st, challanId: dec.id, amountPaisa: 500000 }); expect(await status(dec.id)).toBe("PAID"); expect((await paidByChallan(h.owner, [nov.id])).get(nov.id)).toBe(50000);
  });
  it("ledger, cashbook and audit rows cannot be edited or deleted", async () => {
    const c = await issued(h, st); await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 1000 });
    for (const t of ["ledger_entries", "cashbook_entries", "audit_log", "payment_allocations"]) { await expect(db.d1.prepare(`delete from ${t}`).run()).rejects.toThrow(/never deleted/); await expect(db.d1.prepare(`update ${t} set created_at = 1`).run()).rejects.toThrow(/never changed/); }
  });
});
describe("fees", () => {
  it("applies a change from its month forward and leaves earlier months alone", async () => {
    await expect(changeFees(h.owner, { studentId: st, effectiveMonth: "2026-11", items: [], discounts: [], reason: "Late change" })).rejects.toThrow(/this month or later/);
    await changeFees(h.owner, { studentId: st, effectiveMonth: "2027-01", items: [{ componentId: h.comp("Monthly tuition"), amountPaisa: 600000 }], discounts: [], reason: "Annual rise" });
    expect((await issued(h, st)).netPaisa).toBe(450000); expect((await issued(h, st, { month: "2027-01", dueDate: "2027-01-10" })).netPaisa).toBe(600000);
    const v = (await h.owner.db.list(s.feeVersions, { where: eq(s.feeVersions.effectiveMonth, "2027-01") }))[0]; expect(v.previous!.items[0].amountPaisa).toBe(450000); expect(v.reason).toBe("Annual rise");
  });
  it("charges a late fee once, and only when the rule is on", async () => {
    await issued(h, st, { month: "2026-11", dueDate: "2026-11-10" }); expect(await lateFeeCandidates(h.owner)).toEqual([]);
    await saveSettings(h.owner, orm, { lateFee: { enabled: true, type: "percentage", value: 200, graceDays: 5 } }, "settings.billing"); const o = await h.as("owner", h.owner.user.id);
    expect(await runLateFees(o)).toBe(1); expect(await runLateFees(o)).toBe(0); expect(await bal()).toBe(459000);
  });
  it("discounts siblings by order among active children, and never links by itself", async () => {
    await h.owner.db.batch([h.owner.db.update(s.discountTypes, { active: true }, eq(s.discountTypes.kind, "sibling"))]);
    const two = await admit(h, { name: "Second", admissionDate: "2026-05-01" }); expect((await h.owner.db.get(s.students, two)).familyId).toBeNull();
    await linkFamily(h.owner, { studentId: two, target: "stu-0001", reason: "Same father, confirmed" });
    expect((await issued(h, two)).netPaisa).toBe(405000); expect((await issued(h, st)).netPaisa).toBe(450000);
    await unlinkFamily(h.owner, two, "Entered by mistake"); expect((await h.owner.db.list(s.familyLinkHistory, { where: eq(s.familyLinkHistory.studentId, two) })).map((x) => x.action).sort()).toEqual(["link", "unlink"]);
  });
  it("audits sensitive actions", async () => {
    const c = await issued(h, st), p = await pay(h, h.owner, { studentId: st, challanId: c.id, amountPaisa: 1000 }); await reversePayment(h.owner, p.id, "Test"); await voidChallan(h.owner, { challanId: c.id, reason: "Test", reissue: false });
    const a = (await h.owner.db.list(s.auditLog, { where: and(sql`1=1`) })).map((x) => x.action); for (const k of ["student.admit", "challan.issue", "payment.record", "payment.reverse", "challan.void"]) expect(a).toContain(k);
  });
});
