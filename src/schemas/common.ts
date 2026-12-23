import { z } from "zod";
import { isDate, isMonth } from "@/lib/dates";
import { parseRupees } from "@/lib/money";

/* A string is what a person typed in rupees; a number is already paisa. Parsing twice is therefore safe,
 * which lets the browser and the server share one schema. */
export const money = z.union([z.number().int().min(0).max(1e13), z.string().trim().transform((s, ctx) => {
  const v = parseRupees(s);
  if (v === null) { ctx.addIssue({ code: "custom", message: "Enter an amount in rupees, like 4500" }); return z.NEVER; }
  return v;
})]);
export const positiveMoney = money.refine((v) => v > 0, "Enter an amount above zero");
/** Percent typed as text ("12.5"), stored as hundredths of a percent. */
export const percent = z.union([z.number().int().min(0).max(10000), z.string().trim().transform((s, ctx) => {
  const v = parseRupees(s);
  if (v === null || v > 10000) { ctx.addIssue({ code: "custom", message: "Enter a percentage from 0 to 100" }); return z.NEVER; }
  return v;
})]);
export const date = z.string().refine(isDate, "Choose a date");
export const month = z.string().refine(isMonth, "Choose a month");
export const text = (label: string, max = 120) => z.string().trim().min(1, `Enter ${label}`).max(max, `Keep this under ${max} characters`);
export const optional = (max = 300) => z.string().trim().max(max, `Keep this under ${max} characters`).nullish().transform((v) => v || null);
export const reason = z.string().trim().min(3, "Give a short reason").max(300);
export const id = z.string().min(1, "Choose one").max(64);
export const optionalId = z.string().max(64).nullish().transform((v) => v || null);
export const phone = z.string().trim().max(24).refine((s) => s.replace(/\D/g, "").length >= 7, "Enter a phone number");
export const optionalPhone = z.string().trim().max(24).nullish().transform((v) => v || null).refine((v) => !v || v.replace(/\D/g, "").length >= 7, "Enter a full phone number");
export const cnic = z.string().trim().nullish().transform((v) => (v ? v.replace(/\D/g, "") : null)).refine((v) => !v || v.length === 13, "A CNIC has 13 digits");
export const whole = (min: number, max: number) => z.coerce.number().int("Enter a whole number").min(min, `Minimum ${min}`).max(max, `Maximum ${max}`);
export const custom = z.record(z.string(), z.string().max(300)).default({});
