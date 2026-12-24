import { buildXlsx, type Sheet } from "@/lib/xlsx";
import { formatMonth } from "@/lib/dates";
import { range, recoveryFilter } from "@/lib/filters";
import { AppError } from "@/lib/utils";
import { friendly } from "@/server/context";
import { getCtx } from "@/server/request";
import { accountBalances, cashbookEntries, recovery, statement } from "@/server/services/reports";

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const ctx = await getCtx(); if (!ctx) return new Response("Sign in first", { status: 401 });
  const { kind } = await params, q = Object.fromEntries(new URL(req.url).searchParams), { from, to } = range(q, ctx.today), p = (paisa: number) => ({ paisa });
  try {
    let sheets: Sheet[], name = kind;
    if (kind === "recovery") {
      const r = await recovery(ctx, recoveryFilter(q)); name = `fee-recovery-${ctx.today}`;
      sheets = [{ name: "Students", widths: [16, 26, 26, 18, 16, 10, 40, 14, 16], header: ["Admission no", "Student", "Father", "Contact", "Class", "Section", "Unpaid months", "Oldest due", "Outstanding (Rs)"], rows: r.rows.map((x) => [x.admissionNo, x.name, x.fatherName ?? "", x.contact ?? "", x.className ?? "", x.section ?? "", x.months.map(formatMonth).join(", "), x.oldestDue ?? "", p(x.outstandingPaisa)]), totals: ["Total", null, null, null, null, null, null, null, p(r.totalPaisa)] },
        { name: "By class", widths: [24, 12, 18], header: ["Class", "Students", "Outstanding (Rs)"], rows: r.byClass.map((c) => [c.name, c.students, p(c.paisa)]), totals: ["Total", r.count, p(r.totalPaisa)] }];
    } else if (kind === "statement") {
      const d = await statement(ctx, from, to); name = `statement-${from}-to-${to}`;
      sheets = [{ name: "Summary", widths: [36, 18], header: [`${ctx.school.name}, ${from} to ${to}`, "Rs"], rows: [["Fees billed", p(d.billedPaisa)], ["Fees received", p(d.receivedPaisa)], [`Received on part-paid challans (${d.partialCount})`, p(d.partialPaisa)], ["Outstanding at period end", p(d.outstandingPaisa)], ["Salaries paid", p(d.salariesPaidPaisa)], ["Salaries pending", p(d.salariesPendingPaisa)], ["Total expenses", p(d.expensesPaisa)]], totals: ["Net cash movement", p(d.netPaisa)] },
        { name: "Expenses", widths: [28, 18], header: ["Category", "Rs"], rows: d.expenses.map((e) => [e.name, p(e.amountPaisa)]), totals: ["Total", p(d.expensesPaisa)] },
        { name: "Accounts", widths: [24, 16, 16, 16, 16], header: ["Account", "Opening", "Money in", "Money out", "Closing"], rows: d.accounts.map((a) => [a.name, p(a.openingPaisa), p(a.inPaisa), p(a.outPaisa), p(a.closingPaisa)]) }];
    } else if (kind === "cashbook") {
      const [rows, accounts] = await Promise.all([cashbookEntries(ctx, from, to, q.account || undefined, q.q), accountBalances(ctx, from, to)]); name = `cashbook-${from}-to-${to}`;
      sheets = [{ name: "Cashbook", widths: [14, 18, 50, 16, 16], header: ["Date", "Account", "Description", "In (Rs)", "Out (Rs)"], rows: rows.map((r) => [r.date, r.account ?? "", r.description, r.amountPaisa > 0 ? p(r.amountPaisa) : null, r.amountPaisa < 0 ? p(-r.amountPaisa) : null]) },
        { name: "Balances", widths: [24, 18, 16, 16, 18], header: ["Account", "Opening balance", "Money in", "Money out", "Closing balance"], rows: accounts.filter((a) => !q.account || a.id === q.account).map((a) => [a.name, p(a.openingPaisa), p(a.inPaisa), p(a.outPaisa), p(a.closingPaisa)]) }];
    } else return new Response("Not found", { status: 404 });
    return new Response(buildXlsx(sheets) as BodyInit, { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${name}.xlsx"`, "cache-control": "private, no-store" } });
  } catch (raw) { const e = friendly(raw); if (e instanceof AppError) return new Response(e.message, { status: e.status }); throw e; }
}
