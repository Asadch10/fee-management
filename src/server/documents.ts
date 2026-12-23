import { and, eq } from "drizzle-orm";
import { layoutChallan, layoutDefaulters, layoutReceipt, layoutStatement, layoutVoucher, type Page } from "@/lib/docs/layout";
import type { TemplateConfig } from "@/lib/docs/config";
import { AppError } from "@/lib/utils";
import * as s from "./db/schema";
import { inList } from "./db/tenant-db";
import { need, type Ctx } from "./context";
import { buildSnapshots } from "./services/challans";
import { latestVersion, defaultTemplate } from "./services/templates";
import { defaultersData, statement, type RecoveryFilter } from "./services/reports";

/** Issued challans render from their snapshot and recorded template version. Only a draft preview reads live data. */
export async function challanPages(ctx: Ctx, ids: string[], o: { duplicates?: Set<string>; copy?: number } = {}): Promise<{ pages: Page[]; name: string }> {
  need(ctx, "fees.view");
  const rows = await ctx.db.list(s.challans, { where: inList(s.challans.id, ids) }), list = ids.flatMap((i) => rows.find((r) => r.id === i) ?? []);
  if (!list.length) throw new AppError("Challan not found", 404);
  const drafts = list.filter((c) => !c.snapshot), live = drafts.length ? await buildSnapshots(ctx, drafts) : new Map(), vs = await ctx.db.list(s.templateVersions, { where: inList(s.templateVersions.id, list.flatMap((c) => c.templateVersionId ?? [])) });
  const latest = new Map<string, TemplateConfig>(); for (const t of new Set(drafts.map((d) => d.templateId))) latest.set(t, (await latestVersion(ctx, t)).config);
  return { name: list.length === 1 ? list[0].number ?? "draft-challan" : "challans", pages: list.flatMap((c) => layoutChallan(c.templateVersionId ? vs.find((v) => v.id === c.templateVersionId)!.config : latest.get(c.templateId)!, c.snapshot ?? live.get(c.id)!, c.number ?? "Draft", { duplicate: o.duplicates?.has(c.id), copy: o.copy })) };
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
export async function defaulterPages(ctx: Ctx, f: RecoveryFilter) { return { name: `defaulters-${ctx.today}`, pages: layoutDefaulters((await defaultTemplate(ctx, "defaulters")).version.config, await defaultersData(ctx, f)) }; }
export async function statementPages(ctx: Ctx, from: string, to: string) { return { name: `statement-${from}-to-${to}`, pages: layoutStatement((await defaultTemplate(ctx, "statement")).version.config, await statement(ctx, from, to)) }; }
/** A document may only embed images this school uploaded. */
export const imageLoader = (ctx: Ctx) => async (key: string) => ((await ctx.db.find(s.files, and(eq(s.files.key, key)))) ? ctx.files.get(key) : null);
