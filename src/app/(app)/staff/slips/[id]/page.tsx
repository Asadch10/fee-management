import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, Printer } from "lucide-react";
import { reverseSalary } from "@/app/actions";
import { DataTable } from "@/components/data-table";
import { DocPage } from "@/components/doc-view";
import { ActionButton } from "@/components/form";
import { FormDialog } from "@/components/forms";
import { Page, Section, Status } from "@/components/page";
import { SlipEditor } from "@/components/staff-form";
import { Button } from "@/components/ui/button";
import { formatMonth } from "@/lib/dates";
import { slipItems } from "@/lib/fees";
import { toRupeesInput } from "@/lib/money";
import { can } from "@/server/context";
import { slipPages } from "@/server/documents";
import { slipDetail, staffOptions } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Salary slip" };
export default async function Slip({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("staff.view"), { id } = await params, [d, doc, o] = await found(Promise.all([slipDetail(c, id), slipPages(c, [id]), staffOptions(c)])), { r, m, payments, paid, pending, status } = d, manage = can(c, "staff.manage"), edit = manage && !paid && r.netPaisa >= 0;
  return <Page back={{ href: `/staff?tab=salaries&month=${r.month}`, label: `Salary slips for ${formatMonth(r.month)}` }} title={<span className="flex flex-wrap items-center gap-3">{m.name}<Status value={status} /></span>}
    actions={<><Button asChild variant="ghost"><Link href={`/staff/${m.id}`}>View profile</Link></Button><Button asChild variant="outline"><a href={`/print/slips?ids=${id}`} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Print</a></Button><Button asChild variant="outline"><a href={`/api/pdf/slip/${id}?download=1`}><FileDown strokeWidth={1.5} />PDF</a></Button>{manage && pending > 0 && <FormDialog form="salaryPayment" variant="default" label="Pay salary" title={`Pay ${m.name}`} options={{ methods: o.methods }} defaults={{ recordId: id, amountPaisa: toRupeesInput(pending), date: c.today, methodId: m.methodId ?? o.methods[0]?.value ?? "", reference: "" }} />}</>}>
    <div className={edit ? "grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]" : ""}>
      {edit && <SlipEditor key={JSON.stringify([r.netPaisa, r.items, r.note])} r={{ staffId: m.id, month: r.month, basic: toRupeesInput(r.basicPaisa), bonus: r.bonusPaisa ? toRupeesInput(r.bonusPaisa) : "", advances: r.advancesPaisa ? toRupeesInput(r.advancesPaisa) : "", note: r.note ?? "", items: slipItems(r).map((x) => ({ ...x, amountPaisa: toRupeesInput(x.amountPaisa) })) }} />}
      <div className="min-w-0"><div className="rounded-lg border bg-well p-3 sm:p-5"><DocPage page={doc.pages[0]} className="mx-auto w-full max-w-[800px] shadow-lift" /></div></div>
    </div>
    {payments.length > 0 && <Section className="mt-8" title="Payments"><DataTable cols={[{ key: "voucherNo", label: "Voucher" }, { key: "date", label: "Date", type: "date" }, { key: "method", label: "Method", sub: "reference", hideOnPhone: true }, { key: "amountPaisa", label: "Amount", type: "money" }, { key: "status", label: "Status", type: "status" }, { key: "act", label: "", type: "node" }]} rows={payments.map((p) => ({ id: p.id, voucherNo: p.voucherNo, date: p.date, method: p.snapshot.method, reference: p.reference, amountPaisa: p.amountPaisa, status: p.reversedAt ? "REVERSED" : "PAID", act: <span className="flex justify-end gap-3"><a className="link self-center text-sm" href={`/api/pdf/voucher/${p.id}`} target="_blank" rel="noreferrer">Voucher PDF</a>{manage && !p.reversedAt && <ActionButton action={reverseSalary} input={{ id: p.id }} size="sm" variant="ghost" label="Reverse" text="The money goes back into the account it came from. The voucher stays on record." reason done="Salary payment reversed" />}</span> }))} /></Section>}
  </Page>;
}
