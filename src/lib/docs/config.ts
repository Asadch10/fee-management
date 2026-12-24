import type { TemplateType } from "@/server/db/schema";

export type FieldConfig = { key: string; label: string; show: boolean };
/** What can sit under the total on a challan, in any order. */
export const BLOCKS = { instructions: "Paying at the school", pay: "Paying online with the QR code", bank: "Bank details", lateFee: "Late fee warning", note: "Note" } as const;
export type BlockKey = keyof typeof BLOCKS;
export type TemplateConfig = {
  design?: "modern"; // absent on versions saved before the redesign, which keep printing the way they did
  blocks?: { key: BlockKey; show: boolean }[];
  pay?: { qrMm: number; firstCopyOnly: boolean };
  words?: boolean;
  accent: string;
  logo: { show: boolean; position: "left" | "center" | "right"; sizeMm: number };
  schoolName: string; // blank = use the school profile
  schoolAddress: string;
  headerText: string;
  title: string;
  fields: FieldConfig[];
  sections: Record<string, string>;
  instructions: string;
  bankDetails: string;
  note: string;
  signature: { show: boolean; text: string; image: boolean };
  footerText: string;
  copies: string[]; // challans use 1 to 3, the other documents use the first only
  page: { layout: "a4" | "preprinted"; offsetXmm: number; offsetYmm: number; copyWidthMm: number };
};
export const TEMPLATE_LABELS: Record<TemplateType, string> = { challan: "Challan", receipt: "Receipt", voucher: "Salary voucher", defaulters: "Defaulter list", statement: "Financial statement" };
/** Inks a school can print with. Dark enough to read on paper and to survive a mono printer. */
export const ACCENTS = [["#1f5a45", "Board green"], ["#1d2321", "Ink"], ["#27466f", "Fountain blue"], ["#8a2f2b", "Register red"], ["#6b4a1f", "Ledger brown"]] as const;

const f = (o: Record<string, string>): FieldConfig[] => Object.entries(o).map(([key, label]) => ({ key, label, show: true }));
const base: Omit<TemplateConfig, "title" | "fields" | "sections"> = {
  accent: "#1f5a45",
  logo: { show: true, position: "left", sizeMm: 14 },
  schoolName: "", schoolAddress: "", headerText: "", instructions: "", bankDetails: "", note: "",
  signature: { show: true, text: "Authorised signature", image: true },
  footerText: "", copies: ["Original"],
  page: { layout: "a4", offsetXmm: 0, offsetYmm: 0, copyWidthMm: 99 },
};
export const DEFAULT_CONFIGS: Record<TemplateType, TemplateConfig> = {
  challan: {
    ...base, design: "modern", words: true, pay: { qrMm: 26, firstCopyOnly: false },
    blocks: (Object.keys(BLOCKS) as BlockKey[]).map((key) => ({ key, show: true })),
    title: "Fee challan", copies: ["Student copy", "School copy", "Accounts copy"],
    fields: f({ number: "Challan no", month: "Fee month", studentName: "Student", fatherName: "Father", admissionNo: "Admission no", studentCode: "Student ID", className: "Class", section: "Section", issueDate: "Issue date", dueDate: "Due date" }),
    sections: { charges: "Charges", amount: "Amount (Rs)", discounts: "Discounts", thisMonth: "This challan", previous: "Previous balance", lateFee: "Late fees in previous balance", total: "Total payable", instructions: "How to pay", payOnline: "Scan the QR code with any banking app", sendReceipt: "Send the receipt on WhatsApp", bank: "Bank details", notes: "Please note" },
    instructions: "Pay cash at the school accounts office",
    footerText: "Keep the student copy as your record.",
  },
  receipt: {
    ...base, title: "Payment receipt",
    fields: f({ number: "Receipt no", date: "Received on", studentName: "Student", fatherName: "Father", admissionNo: "Admission no", className: "Class", challanNo: "Against challan", method: "Method", reference: "Reference", receivedBy: "Recorded by" }),
    sections: { amount: "Amount received", words: "In words", balance: "Balance after this payment" },
    footerText: "This receipt is valid only for the payment named above.",
  },
  voucher: {
    ...base, title: "Salary voucher", signature: { show: true, text: "Received by", image: false },
    fields: f({ number: "Voucher no", date: "Paid on", staffName: "Name", staffCode: "Staff ID", designation: "Designation", month: "Salary month", method: "Method", reference: "Reference" }),
    sections: { basic: "Basic salary", allowances: "Allowances", bonus: "Bonus", deductions: "Deductions", advances: "Advances recovered", net: "Net salary", paid: "Paid by this voucher", pending: "Still pending" },
  },
  defaulters: {
    ...base, title: "Defaulter list", signature: { ...base.signature, show: false },
    fields: f({ admissionNo: "Admission no", name: "Student", fatherName: "Father", contact: "Contact", className: "Class", months: "Unpaid months", outstanding: "Outstanding (Rs)" }),
    sections: { total: "Total outstanding", count: "Students" },
  },
  statement: {
    ...base, title: "Financial statement",
    fields: f({ fees: "Fees", salaries: "Salaries", expenses: "Expenses by category", accounts: "Accounts", net: "Net cash movement" }),
    sections: { billed: "Fees billed", received: "Fees received", outstanding: "Outstanding at period end", partial: "Received on part-paid challans", paid: "Salaries paid", pending: "Salaries pending", opening: "Opening", in: "Money in", out: "Money out", closing: "Closing", totalExpenses: "Total expenses" },
    signature: { ...base.signature, text: "Principal" },
  },
};
/** The standard wording of earlier versions. A school that wrote its own keeps it. */
const OLD_INSTRUCTIONS = ["Pay at the school office or by bank transfer before the due date. Bring this challan with you.", "Pay at the school office before the due date. Bring this challan with you."];
/** Brings a saved challan config up to the current design, keeping what the school chose. */
export function upgrade(type: TemplateType, c: TemplateConfig): TemplateConfig {
  if (type !== "challan") return c;
  const d = DEFAULT_CONFIGS.challan;
  return { ...c, design: "modern", instructions: OLD_INSTRUCTIONS.includes(c.instructions) ? d.instructions : c.instructions, words: c.words ?? d.words, pay: c.pay ?? d.pay, blocks: [...(c.blocks ?? []), ...d.blocks!.filter((b) => !c.blocks?.some((x) => x.key === b.key))], sections: Object.fromEntries(Object.entries(d.sections).map(([k, x]) => [k, c.sections[k] ?? x])) };
}
