import { z } from "zod";
import { date, id, month, optional, optionalId, positiveMoney, reason, text, money } from "./common";
export const extraSchema = z.object({ label: text("a label", 60), amountPaisa: positiveMoney });
export const generateSchema = z.object({
  scope: z.enum(["all", "class", "section", "students"]), classId: optionalId, sectionId: optionalId, studentIds: z.array(z.string()).max(2000).default([]),
  month, dueDate: date, includePrevious: z.boolean(), extras: z.array(extraSchema).max(10).default([]), extraDiscountPaisa: money.default(0), extraDiscountLabel: optional(60), notes: optional(300),
}).superRefine((v, ctx) => {
  if ((v.scope === "class" || v.scope === "section") && !v.classId) ctx.addIssue({ code: "custom", path: ["classId"], message: "Choose a class" });
  if (v.scope === "section" && !v.sectionId) ctx.addIssue({ code: "custom", path: ["sectionId"], message: "Choose a section" });
  if (v.scope === "students" && !v.studentIds.length) ctx.addIssue({ code: "custom", path: ["studentIds"], message: "Choose at least one student" });
});
export type GenerateInput = z.output<typeof generateSchema>;
export const draftSchema = z.object({
  challanId: id, dueDate: date, templateId: id, includePrevious: z.boolean(), notes: optional(300),
  lines: z.array(z.object({ componentId: z.string().nullable(), label: text("a label", 60), glLabel: z.string().max(60), amountPaisa: money })).min(1, "Keep at least one charge").max(25),
  discounts: z.array(z.object({ discountTypeId: z.string().nullable(), label: text("a label", 60), amountPaisa: money })).max(10),
}).refine((v) => v.lines.reduce((s, l) => s + l.amountPaisa, 0) >= v.discounts.reduce((s, d) => s + d.amountPaisa, 0), { path: ["discounts"], message: "Discounts are more than the charges" });
export const dueDateSchema = z.object({ challanId: id, dueDate: date });
/** Either the challans chosen by hand, or every unpaid one of a month, optionally for one class. */
export const dueDatesSchema = z.object({ ids: z.array(id).max(3000).default([]), month, classId: optionalId, dueDate: date });
export const voidSchema = z.object({ challanId: id, reason, reissue: z.boolean() });
