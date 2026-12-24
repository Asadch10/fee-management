import { eq } from "drizzle-orm";
import { AppError, newId } from "@/lib/utils";
import { sha256 } from "./crypto";
import * as s from "./db/schema";
import { commit, need, type Ctx } from "./context";
import type { Permission } from "@/lib/permissions";

type Kind = "logo" | "signature" | "photo" | "proof" | "receipt" | "qr";
const RULES: Record<Kind, { max: number; pdf: boolean; perms: Permission[] }> = {
  logo: { max: 1_000_000, pdf: false, perms: ["settings.manage"] }, signature: { max: 1_000_000, pdf: false, perms: ["settings.manage"] }, qr: { max: 2_000_000, pdf: false, perms: ["settings.manage"] },
  photo: { max: 2_000_000, pdf: false, perms: ["students.manage", "staff.manage"] }, proof: { max: 5_242_880, pdf: true, perms: ["payments.record"] }, receipt: { max: 5_242_880, pdf: true, perms: ["expenses.manage"] },
};
/** The type comes from the file's first bytes, never from its name or the browser. */
export function sniff(b: Uint8Array): { mime: string; ext: string } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}
export function checkFile(kind: Kind, b: Uint8Array) {
  const r = RULES[kind], t = sniff(b);
  if (b.length > r.max) throw new AppError(`Files can be up to ${Math.round(r.max / 1_000_000)} MB`);
  if (!t || (t.ext === "pdf" && !r.pdf)) throw new AppError(r.pdf ? "Upload a PNG, JPG or PDF" : "Upload a PNG or JPG");
  return t;
}
export const isUploadKind = (k: unknown): k is Kind => typeof k === "string" && k in RULES;
export async function saveUpload(ctx: Ctx, kind: Kind, name: string, bytes: Uint8Array) {
  need(ctx, ...RULES[kind].perms);
  const t = checkFile(kind, bytes), hash = await sha256(bytes), id = newId(), key = `${ctx.db.tenantId}/${kind}/${id}.${t.ext}`;
  const same = kind === "proof" ? await ctx.db.select({ receipt: s.payments.receiptNo, date: s.payments.date }, s.files, { join: [[s.payments, eq(s.payments.proofFileId, s.files.id)]], where: eq(s.files.hash, hash), limit: 5 }) : [];
  await ctx.files.put(key, bytes, t.mime);
  await commit(ctx, [ctx.db.insert(s.files, { id, key, kind, name: name.slice(0, 120), mime: t.mime, size: bytes.length, hash, uploadedBy: ctx.user.id })]);
  const used = same.find((x) => x.date);
  return { id, key, name, warning: used ? `This file is already attached to ${used.receipt ? `receipt ${used.receipt}` : `a payment dated ${used.date}`}` : null };
}
/** Which permission opens each kind of stored file. Logos, signatures and payment QR codes are open to everyone in the school. */
export const READ: Record<string, Permission[]> = { logo: [], signature: [], qr: [], photo: ["students.view", "staff.view"], proof: ["payments.view"], receipt: ["expenses.manage", "reports.view"] };
