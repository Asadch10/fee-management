import { and, asc, eq, isNull } from "drizzle-orm";
import { layoutChallan, layoutDefaulters, layoutReceipt, layoutSlip, layoutStatement, layoutVoucher, type Page } from "@/lib/docs/layout";
import { DEFAULT_CONFIGS, upgrade, type TemplateConfig } from "@/lib/docs/config";
import { AppError } from "@/lib/utils";
import * as s from "./db/schema";
import { inList } from "./db/tenant-db";
import { need, type Ctx } from "./context";
import { buildSnapshots, currentSnapshot, paymentBlock, schoolBlock } from "./services/challans";
import { slipItems, slipNumber } from "@/lib/fees";
import { latestVersion, defaultTemplate } from "./services/templates";
import { defaultersData, statement, type RecoveryFilter } from "./services/reports";

/** The fees, names and dates of an issued challan come from its snapshot, and its wording from its template version. The due date, the layout and how to pay are always current. A void challan stays as it was. */
export async function challanPages(ctx: Ctx, ids: string[], o: { duplicates?: Set<string>; copy?: number } = {}): Promise<{ pages: Page[]; name: string }> {
  need(ctx, "fees.view");
  const rows = await ctx.db.list(s.challans, { where: inList(s.challans.id, ids) }), list = ids.flatMap((i) => rows.find((r) => r.id === i) ?? []);
  if (!list.length) throw new AppError("Challan not found", 404);
  const drafts = list.filter((c) => !c.snapshot), live = drafts.length ? await buildSnapshots(ctx, drafts) : new Map(), vs = await ctx.db.list(s.templateVersions, { where: inList(s.templateVersions.id, list.flatMap((c) => c.templateVersionId ?? [])) });
  const latest = new Map<string, TemplateConfig>(); for (const t of new Set(drafts.map((d) => d.templateId))) latest.set(t, (await latestVersion(ctx, t)).config);
  const payment = await paymentBlock(ctx), draw = (c: (typeof list)[number]) => {
    const config = c.templateVersionId ? vs.find((v) => v.id === c.templateVersionId)!.config : latest.get(c.templateId)!, snap = c.snapshot ? currentSnapshot(ctx, c, c.snapshot) : live.get(c.id)!, o2 = { duplicate: o.duplicates?.has(c.id), copy: o.copy };
    return c.lifecycle === "VOID" ? layoutChallan(config, snap, c.number ?? "Draft", o2) : layoutChallan(upgrade("challan", config), { ...snap, payment }, c.number ?? "Draft", o2);
  };
  return { name: list.length === 1 ? list[0].number ?? "draft-challan" : "challans", pages: list.flatMap(draw) };
}
export async function receiptPages(ctx: Ctx, id: string) {
  need(ctx, "payments.view");
  const p = await ctx.db.get(s.payments, id, "Payment"); if (!p.receiptSnapshot || !p.receiptNo) throw new AppError("This payment has no receipt yet", 404);
  return { name: p.receiptNo, pages: layoutReceipt((await ctx.db.get(s.templateVersions, p.receiptTemplateVersionId!)).config, p.receiptSnapshot, p.receiptNo) };
}
export async function voucherPages(ctx: Ctx, id: string) {
  need(ctx, "staff.view");
  const p = await ctx.db.get(s.salaryPayments, id, "Voucher");
  return { name: p.voucherNo, pages: layoutVoucher((await ctx.db.get(s.templateVersions, p.templateVersionId)).config, p.snapshot, p.voucherNo) };
}
/** A slip follows its salary record, which cannot change once any of it is paid, and lists the payments made so far. */
export async function slipPages(ctx: Ctx, ids: string[]) {
  need(ctx, "staff.view");
  const rows = await ctx.db.list(s.salaryRecords, { where: inList(s.salaryRecords.id, ids) }), list = ids.flatMap((i) => rows.find((r) => r.id === i) ?? []);
  if (!list.length) throw new AppError("Salary slip not found", 404);
  const [people, pays, des, tpl] = await Promise.all([ctx.db.list(s.staff, { where: inList(s.staff.id, list.map((r) => r.staffId)) }), ctx.db.list(s.salaryPayments, { where: and(inList(s.salaryPayments.recordId, ids), isNull(s.salaryPayments.reversedAt)), orderBy: asc(s.salaryPayments.date) }), ctx.db.list(s.designations, {}), defaultTemplate(ctx, "voucher")]);
  const L = { ...DEFAULT_CONFIGS.voucher.sections, ...tpl.version.config.sections };
  const pages = list.flatMap((r) => {
    const m = people.find((p) => p.id === r.staffId)!, items = slipItems(r), line = (label: string, amountPaisa: number) => (amountPaisa ? [{ label, amountPaisa }] : []);
    return layoutSlip(tpl.version.config, { school: schoolBlock(ctx), number: slipNumber(m.code, r.month), month: r.month, staffName: m.name, staffCode: m.code, designation: r.designation || des.find((d) => d.id === m.designationId)?.name || "", joiningDate: m.joiningDate, netPaisa: r.netPaisa, note: r.note ?? "",
      earnings: [{ label: L.basic, amountPaisa: r.basicPaisa }, ...items.filter((x) => x.kind === "add"), ...line(L.bonus, r.bonusPaisa)], deductions: [...items.filter((x) => x.kind === "less"), ...line(L.advances, r.advancesPaisa)],
      payments: pays.filter((p) => p.recordId === r.id).map((p) => ({ date: p.date, method: p.snapshot.method, reference: p.reference ?? "", voucherNo: p.voucherNo, amountPaisa: p.amountPaisa })) });
  });
  const one = list.length === 1 ? people.find((p) => p.id === list[0].staffId)! : null;
  return { name: one ? `salary-slip-${slipNumber(one.code, list[0].month)}` : `salary-slips-${list[0].month}`, pages };
}
export async function defaulterPages(ctx: Ctx, f: RecoveryFilter) { return { name: `defaulters-${ctx.today}`, pages: layoutDefaulters((await defaultTemplate(ctx, "defaulters")).version.config, await defaultersData(ctx, f)) }; }
export async function statementPages(ctx: Ctx, from: string, to: string) { return { name: `statement-${from}-to-${to}`, pages: layoutStatement((await defaultTemplate(ctx, "statement")).version.config, await statement(ctx, from, to)) }; }
/** A document may only embed images this school uploaded. */
export const imageLoader = (ctx: Ctx) => async (key: string) => ((await ctx.db.find(s.files, and(eq(s.files.key, key)))) ? ctx.files.get(key) : null);
