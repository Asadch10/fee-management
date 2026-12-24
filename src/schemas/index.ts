import { z } from "zod";
import { patternError } from "@/lib/numbering";
import { cnic, custom, date, id, money, month, optional, optionalId, optionalPhone, percent, phone, positiveMoney, reason, text, whole } from "./common";
export * from "./common";
export * from "./challans";

const pattern = z.string().trim().superRefine((v, ctx) => { const e = patternError(v); if (e) ctx.addIssue({ code: "custom", message: e }); });
const tz = z.string().refine((v) => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; } }, "Unknown timezone");

export const registerSchema = z.object({
  schoolName: text("the school name"), address: text("the full address", 300), phone, email: z.email("Enter a valid email"),
  principalName: text("the principal or owner name"), sessionName: text("the academic session", 20), timezone: tz,
  adminEmail: z.email("Enter a valid email").transform((s) => s.toLowerCase()), password: z.string().min(10, "Use at least 10 characters").max(128),
});
export const loginSchema = z.object({ email: z.email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export const profileSchema = z.object({
  name: text("the school name"), address: text("the full address", 300), phone, email: z.email("Enter a valid email"),
  principalName: text("the principal or owner name"), timezone: tz, logoKey: optional(200), signatureKey: optional(200),
});
export const sessionSchema = z.object({ name: text("a session name", 20), startsOn: date, endsOn: date }).refine((v) => v.endsOn > v.startsOn, { path: ["endsOn"], message: "Must be after the start date" });
export const classSchema = z.object({
  name: text("a class name", 60), sessionId: id, teacherStaffId: optionalId, feePackageId: optionalId,
  capacity: z.union([z.literal("").transform(() => null), z.null(), whole(1, 1000)]).optional().transform((v) => v ?? null),
  sections: z.string().trim().max(300).default("").transform((s) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))]).or(z.array(z.string().trim().min(1))),
  active: z.boolean().default(true),
});
export const componentSchema = z.object({ name: text("a name", 60), glLabel: text("a report label", 60), recurring: z.boolean(), active: z.boolean().default(true) });
export const packageSchema = z.object({ name: text("a name", 60), items: z.array(z.object({ componentId: id, amountPaisa: money })), active: z.boolean().default(true) });
export const discountSchema = z.object({
  name: text("a name", 60), kind: z.enum(["fixed", "percentage", "sibling", "scholarship", "custom"]), unit: z.enum(["paisa", "bps"]),
  value: money, tiers: z.array(z.object({ childOrder: whole(1, 12), value: money })).nullish().transform((v) => v ?? null),
  componentIds: z.array(z.string()).nullish().transform((v) => v ?? null), requiresReason: z.boolean().default(true), active: z.boolean().default(true),
}).superRefine((v, ctx) => {
  if (v.unit === "bps" && v.value > 10000) ctx.addIssue({ code: "custom", path: ["value"], message: "A percentage cannot pass 100" });
  if (v.kind === "sibling" && !v.tiers?.length) ctx.addIssue({ code: "custom", path: ["tiers"], message: "Add at least one child position" });
  if (v.unit === "bps" && v.tiers?.some((t) => t.value > 10000)) ctx.addIssue({ code: "custom", path: ["tiers"], message: "A percentage cannot pass 100" });
});
export const nameSchema = z.object({ name: text("a name", 60), active: z.boolean().default(true) });
export const accountSchema = z.object({ name: text("a name", 60), kind: z.enum(["cash", "bank"]), active: z.boolean().default(true) });
/** How parents pay: cash always, and online through one QR code. */
export const waysToPaySchema = z.object({ online: z.boolean(), qrKey: optional(200), show: z.boolean(), whatsapp: z.union([z.literal(""), phone]) }).refine((v) => !v.online || !v.show || !!v.qrKey, { path: ["qrKey"], message: "Upload the QR code first" });
export const customFieldSchema = z.object({
  target: z.enum(["student", "staff"]), label: text("a label", 60), type: z.enum(["text", "number", "date", "dropdown", "yesno"]),
  options: z.string().max(500).default("").transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean)).or(z.array(z.string())), required: z.boolean(), active: z.boolean().default(true),
}).refine((v) => v.type !== "dropdown" || v.options.length > 1, { path: ["options"], message: "Add at least two options, separated by commas" });
export const numberingSchema = z.object({ student: pattern, admission: pattern, challan: pattern, receipt: pattern, voucher: pattern, staff: pattern })
  .refine((v) => !/\{(YYYY|YY|MM)\}/.test(v.student), { path: ["student"], message: "A Student ID never contains a year or month" });
export const billingSchema = z.object({
  approvalThresholdPaisa: positiveMoney, dueDay: whole(1, 31),
  lateFee: z.discriminatedUnion("type", [
    z.object({ enabled: z.boolean(), type: z.literal("fixed"), value: money, graceDays: whole(0, 90) }),
    z.object({ enabled: z.boolean(), type: z.literal("percentage"), value: percent, graceDays: whole(0, 90) }),
  ]),
});
export const roleSchema = z.object({ name: text("a role name", 40), permissions: z.array(z.string()) });
export const userSchema = z.object({ name: text("a name", 80), email: z.email("Enter a valid email").transform((s) => s.toLowerCase()), password: z.string().min(10, "Use at least 10 characters").max(128), roleId: id, staffId: optionalId });

const guardian = z.object({ name: optional(120), phone: optionalPhone, cnic });
export const studentSchema = z.object({
  name: text("the student name"), photoKey: optional(200), gender: z.enum(["male", "female", "other"]), dob: z.union([date, z.literal("").transform(() => null), z.null()]).optional().transform((v) => v ?? null),
  admissionDate: date, address: optional(300), admissionNo: optional(40),
  father: guardian.extend({ name: text("the father's name") }), mother: guardian, emergency: z.object({ name: optional(120), phone: optionalPhone }), guardianAddress: optional(300),
  classId: id, sectionId: optionalId, classAdmissionDate: z.union([date, z.literal("").transform(() => null), z.null()]).optional().transform((v) => v ?? null),
  custom,
});
export const feeItems = z.array(z.object({ componentId: id, amountPaisa: money }));
export const feeDiscounts = z.array(z.object({ discountTypeId: id, value: money.nullable(), reason: z.string().trim().max(300) }));
export const admitSchema = studentSchema.extend({
  items: feeItems, discounts: feeDiscounts, linkToStudentId: optionalId, linkReason: optional(300),
});
export const feeChangeSchema = z.object({ studentId: id, effectiveMonth: month, items: feeItems, discounts: feeDiscounts, reason });
export const linkSchema = z.object({ studentId: id, target: z.string().trim().min(1, "Enter a Student ID").max(64), reason });
export const mergeSchema = z.object({ fromFamilyId: id, intoFamilyId: id, reason });

export const paymentSchema = z.object({
  studentId: id, challanId: optionalId, amountPaisa: positiveMoney, methodId: id, date, reference: optional(80), proofFileId: optionalId, note: optional(300), manual: z.boolean().default(false),
});
export const adjustmentSchema = z.object({ studentId: id, direction: z.enum(["reduce", "increase"]), amountPaisa: positiveMoney, reason });

const payItems = z.array(z.object({ label: text("a name", 40), kind: z.enum(["add", "less"]), amountPaisa: positiveMoney })).max(12, "Keep this to 12 lines").default([]);
const payNet = (v: { payItems: { kind: string; amountPaisa: number }[] }) => v.payItems.reduce((a, x) => a + (x.kind === "add" ? x.amountPaisa : -x.amountPaisa), 0);
export const OTHER = "other"; // chosen when the designation is not in the list yet
export const staffSchema = z.object({
  name: text("a name"), photoKey: optional(200), phone: optionalPhone, cnic, designationId: optionalId, joiningDate: date, salaryPaisa: money,
  methodId: optionalId, status: z.enum(["active", "on_leave", "left"]).default("active"), payItems, newDesignation: optional(60), custom,
}).refine((v) => v.designationId !== OTHER || !!v.newDesignation, { path: ["newDesignation"], message: "Enter the designation" });
export const salaryChangeSchema = z.object({ staffId: id, salaryPaisa: money, effectiveMonth: month, reason });
export const salaryRecordSchema = z.object({ staffId: id, month, basicPaisa: money, payItems, bonusPaisa: money, advancesPaisa: money, note: optional(300) })
  .refine((v) => v.basicPaisa + v.bonusPaisa + payNet(v) >= v.advancesPaisa, { path: ["advancesPaisa"], message: "Deductions are more than the salary" });
export const salaryPaymentSchema = z.object({ recordId: id, amountPaisa: positiveMoney, methodId: id, date, reference: optional(80) });
export const expenseSchema = z.object({ title: text("a title"), categoryId: id, amountPaisa: positiveMoney, date, methodId: id, description: optional(500), receiptFileId: optionalId });
export const transferSchema = z.object({ fromAccountId: optionalId, toAccountId: optionalId, amountPaisa: positiveMoney, date, note: text("a note", 200) })
  .refine((v) => v.fromAccountId || v.toAccountId, { path: ["fromAccountId"], message: "Choose at least one account" })
  .refine((v) => v.fromAccountId !== v.toAccountId, { path: ["toAccountId"], message: "Choose two different accounts" });
export const openingSchema = z.object({ accountId: id, amountPaisa: positiveMoney, date });

export const rolloverSchema = z.object({
  name: text("a session name", 20), startsOn: date, endsOn: date,
  mapping: z.array(z.object({ classId: id, toClassId: z.string() })), // "graduate" or a class id from the closing session, whose copy receives the students
  repeatStudentIds: z.array(z.string()).default([]), reason,
}).refine((v) => v.endsOn > v.startsOn, { path: ["endsOn"], message: "Must be after the start date" });

const short = z.string().max(200), long = z.string().max(800);
export const templateConfigSchema = z.object({
  design: z.literal("modern").optional(), words: z.boolean().optional(), pay: z.object({ qrMm: whole(18, 40), firstCopyOnly: z.boolean() }).optional(),
  blocks: z.array(z.object({ key: z.enum(["pay", "instructions", "bank", "lateFee", "note"]), show: z.boolean() })).max(5).refine((b) => new Set(b.map((x) => x.key)).size === b.length, "Each part can appear once").optional(),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i), logo: z.object({ show: z.boolean(), position: z.enum(["left", "center", "right"]), sizeMm: whole(8, 30) }),
  schoolName: short, schoolAddress: z.string().max(300), headerText: short, title: text("a title", 60),
  fields: z.array(z.object({ key: z.string().max(40), label: text("a label", 40), show: z.boolean() })).max(20),
  sections: z.record(z.string(), z.string().max(60)), instructions: long, bankDetails: long, note: long,
  signature: z.object({ show: z.boolean(), text: z.string().max(60), image: z.boolean() }), footerText: short,
  copies: z.array(text("a copy name", 40)).min(1).max(3),
  page: z.object({ layout: z.enum(["a4", "preprinted"]), offsetXmm: z.coerce.number().min(-30).max(30), offsetYmm: z.coerce.number().min(-30).max(30), copyWidthMm: z.coerce.number().min(60).max(148) }),
});
