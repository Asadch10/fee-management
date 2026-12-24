import type { TemplateType } from "@/server/db/schema";
import type { TemplateConfig } from "./config";
import type { ChallanSnapshot, PaymentBlock, SchoolBlock } from "./data";
import { layoutChallan, layoutDefaulters, layoutReceipt, layoutStatement, layoutVoucher, type Page } from "./layout";
/** Invented figures, used only for template previews and the public page. */
/** The code in this picture says it is a sample. It cannot receive money. */
export const SAMPLE_PAYMENT: PaymentBlock = { methods: [{ name: "Easypaisa", title: "Iqra Model School", number: "0300 0000000", qrKey: "/sample-qr.png" }], whatsapp: "0300 0000000" };
export const sampleChallan = (school: SchoolBlock, payment: PaymentBlock | undefined = SAMPLE_PAYMENT): ChallanSnapshot => ({
  payment,
  school, student: { name: "Ayesha Khan", code: "STU-0042", admissionNo: "ADM-2026-0042", fatherName: "Imran Khan", className: "Class 5", section: "Blue" }, month: "2026-12", issueDate: "2026-12-01", dueDate: "2026-12-10",
  lines: [["Monthly tuition", 450000], ["Computer", 50000], ["Transport", 250000]].map(([label, amountPaisa]) => ({ componentId: null, label: label as string, glLabel: "", amountPaisa: amountPaisa as number })),
  discounts: [{ discountTypeId: null, label: "Sibling discount", amountPaisa: 75000 }], netPaisa: 675000, previousPaisa: 200000, lateFeePaisa: 0, totalPaisa: 875000, lateFeeText: "", notes: "",
});
export function samplePages(type: TemplateType, c: TemplateConfig, school: SchoolBlock, real?: { snapshot: ChallanSnapshot; number: string } | null, payment?: PaymentBlock): Page[] {
  if (type === "challan") return layoutChallan(c, real?.snapshot ?? sampleChallan(school, payment), real?.number ?? "CH-2026-0042");
  if (type === "receipt") return layoutReceipt(c, { school, date: "2026-12-08", studentName: "Ayesha Khan", fatherName: "Imran Khan", admissionNo: "ADM-2026-0042", className: "Class 5 Blue", challanNo: "CH-2026-0042", method: "Bank transfer", reference: "HBL-884120", receivedBy: "Sana Malik", amountPaisa: 500000, balancePaisa: 375000 }, "RCPT-2026-0031");
  if (type === "voucher") return layoutVoucher(c, { school, date: "2026-12-01", staffName: "Nadia Hussain", staffCode: "EMP-0003", designation: "Teacher", month: "2026-11", method: "Bank transfer", reference: "HBL-884377", basicPaisa: 5500000, allowancesPaisa: 300000, bonusPaisa: 0, deductionsPaisa: 100000, advancesPaisa: 200000, netPaisa: 5500000, paidPaisa: 5500000, pendingPaisa: 0 }, "SV-2026-0007");
  if (type === "defaulters") return layoutDefaulters(c, { school, subtitle: "As of 2026-12-15", totalPaisa: 1925000, rows: [["ADM-2026-0042", "Ayesha Khan", "Imran Khan", "0300 1234567", "Class 5 Blue", "Dec 2026", 875000], ["ADM-2026-0017", "Bilal Ahmed", "Tariq Ahmed", "0321 7654321", "Class 7 A", "Nov 2026, Dec 2026", 1050000]].map((r) => ({ admissionNo: r[0] as string, name: r[1] as string, fatherName: r[2] as string, contact: r[3] as string, className: r[4] as string, months: r[5] as string, outstandingPaisa: r[6] as number })) });
  return layoutStatement(c, { school, from: "2026-12-01", to: "2026-12-31", billedPaisa: 48200000, receivedPaisa: 39150000, outstandingPaisa: 12400000, partialPaisa: 2100000, partialCount: 6, salariesPaidPaisa: 21000000, salariesPendingPaisa: 3500000, expenses: [{ name: "Electricity", amountPaisa: 2840000 }, { name: "Rent", amountPaisa: 6000000 }], expensesPaisa: 8840000, accounts: [{ name: "Cash", openingPaisa: 4500000, inPaisa: 18150000, outPaisa: 11340000, closingPaisa: 11310000 }, { name: "Bank", openingPaisa: 32000000, inPaisa: 21000000, outPaisa: 18500000, closingPaisa: 34500000 }], netPaisa: 9310000 });
}
