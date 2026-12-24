export type LateFeeRule = { enabled: boolean; type: "fixed" | "percentage"; value: number; graceDays: number };
export type Settings = {
  numbering: { student: string; admission: string; challan: string; receipt: string; voucher: string; staff: string };
  approvalThresholdPaisa: number;
  dueDay: number;
  lateFee: LateFeeRule; // value is paisa for fixed, bps for percentage
  dashboard: { cards: string[]; actions: string[] };
  checklistDismissed: boolean;
  whatsapp: { number: string; show: boolean }; // where parents send proof of an online payment
};
export const DASHBOARD_CARDS: Record<string, string> = {
  collected: "Collected this month", billed: "Billed this month", outstanding: "Outstanding", partial: "Partial payments",
  students: "Active students", classes: "Classes", staff: "Staff", salariesPaid: "Salaries paid", salariesPending: "Salaries pending",
  expenses: "Expenses", cash: "Cash balance", bank: "Bank balance", net: "Net cash movement",
};
export const DASHBOARD_ACTIONS: Record<string, { label: string; href: string; permission: string }> = {
  admit: { label: "Admit student", href: "/students/new", permission: "students.manage" },
  generate: { label: "Generate challans", href: "/challans/generate", permission: "challans.manage" },
  payment: { label: "Record payment", href: "/payments/new", permission: "payments.record" },
  expense: { label: "Record expense", href: "/expenses", permission: "expenses.manage" },
  recovery: { label: "Fee recovery", href: "/recovery", permission: "reports.view" },
  statement: { label: "Monthly statement", href: "/statement", permission: "reports.view" },
};
export const DEFAULT_SETTINGS: Settings = {
  numbering: { student: "STU-{NNNN}", admission: "ADM-{YYYY}-{NNNN}", challan: "CH-{YYYY}-{NNNN}", receipt: "RCPT-{YYYY}-{NNNN}", voucher: "SV-{YYYY}-{NNNN}", staff: "EMP-{NNNN}" },
  approvalThresholdPaisa: 50_000_00,
  dueDay: 10,
  lateFee: { enabled: false, type: "fixed", value: 500_00, graceDays: 5 },
  dashboard: { cards: ["collected", "billed", "outstanding", "partial", "students", "classes", "staff", "salariesPaid", "salariesPending", "expenses", "cash", "bank", "net"], actions: ["payment", "generate", "admit", "expense"] },
  checklistDismissed: false,
  whatsapp: { number: "", show: false },
};
export const DEFAULT_COMPONENTS = [
  ["Monthly tuition", "Tuition income", true], ["Admission fee", "Admission income", false], ["Annual charges", "Annual charges income", false],
  ["Exam", "Examination income", false], ["Computer", "Computer lab income", true], ["Transport", "Transport income", true],
  ["Stationery", "Stationery income", false], ["Other", "Other income", false],
] as const;
export const DEFAULT_CATEGORIES = ["Electricity", "Water", "Gas", "Internet", "Rent", "Stationery", "Furniture", "Repairs", "Cleaning", "Transportation", "Staff-related", "Other"];
export const DEFAULT_DESIGNATIONS = ["Principal", "Teacher", "Accountant", "Clerk", "Driver", "Support staff"];
