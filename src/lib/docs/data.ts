import type { ChallanDiscount, ChallanLine } from "@/server/db/schema";
export type SchoolBlock = { name: string; address: string; phone: string; email: string; logoKey: string | null; signatureKey: string | null };
/** How parents can pay online: one QR code, and where to send the receipt. */
export type PaymentBlock = { methods: { name: string; title: string; number: string; qrKey: string | null }[]; whatsapp: string };
export const onlinePayment = (qrKey: string, whatsapp: string): PaymentBlock => ({ methods: [{ name: "Online", title: "", number: "", qrKey }], whatsapp });
/** Everything a challan prints. Written once when it is issued and never read back from live tables. */
export type ChallanSnapshot = {
  school: SchoolBlock;
  student: { name: string; code: string; admissionNo: string; fatherName: string; className: string; section: string };
  month: string; issueDate: string; dueDate: string;
  lines: ChallanLine[]; discounts: ChallanDiscount[];
  netPaisa: number; previousPaisa: number; lateFeePaisa: number; totalPaisa: number;
  lateFeeText: string; notes: string;
  payment?: PaymentBlock; // absent on challans issued before payment details existed
};
export type ReceiptSnapshot = {
  school: SchoolBlock; date: string; studentName: string; fatherName: string; admissionNo: string; className: string;
  challanNo: string; method: string; reference: string; receivedBy: string; amountPaisa: number; balancePaisa: number;
};
export type VoucherSnapshot = {
  school: SchoolBlock; date: string; staffName: string; staffCode: string; designation: string; month: string; method: string; reference: string;
  basicPaisa: number; allowancesPaisa: number; bonusPaisa: number; deductionsPaisa: number; advancesPaisa: number; netPaisa: number; paidPaisa: number; pendingPaisa: number;
};
export type DefaultersData = {
  school: SchoolBlock; subtitle: string;
  rows: { admissionNo: string; name: string; fatherName: string; contact: string; className: string; months: string; outstandingPaisa: number }[];
  totalPaisa: number;
};
export type StatementData = {
  school: SchoolBlock; from: string; to: string;
  billedPaisa: number; receivedPaisa: number; outstandingPaisa: number; partialPaisa: number; partialCount: number;
  salariesPaidPaisa: number; salariesPendingPaisa: number;
  expenses: { name: string; amountPaisa: number }[]; expensesPaisa: number;
  accounts: { name: string; openingPaisa: number; inPaisa: number; outPaisa: number; closingPaisa: number }[];
  netPaisa: number;
};
/** A month's salary for one person, drawn from its record and the payments made against it. */
export type SlipData = {
  school: SchoolBlock; number: string; month: string; staffName: string; staffCode: string; designation: string; joiningDate: string;
  earnings: { label: string; amountPaisa: number }[]; deductions: { label: string; amountPaisa: number }[]; netPaisa: number;
  payments: { date: string; method: string; reference: string; voucherNo: string; amountPaisa: number }[]; note: string;
};
