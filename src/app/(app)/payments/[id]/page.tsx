import type { Metadata } from "next";
import Link from "next/link";
import { FileDown } from "lucide-react";
import { decidePayment, reversePayment } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { DocPage } from "@/components/doc-view";
import { ActionButton } from "@/components/form";
import { Details, Money, Page, Section, Sheet, Status } from "@/components/page";
import { formatDate, formatInstant } from "@/lib/dates";
import { can } from "@/server/context";
import { receiptPages } from "@/server/documents";
import { paymentDetail } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Payment" };
export default async function Payment({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("payments.view"), { id } = await params, { p, st, method: m, ch, proof, twin } = await found(paymentDetail(c, id)), doc = p.receiptNo ? await receiptPages(c, id) : null, decide = p.state === "PENDING" && can(c, "payments.approve");
  return <Page back={{ href: "/payments", label: "Payments" }} title={<span className="flex flex-wrap items-center gap-3">{p.receiptNo ?? "Payment"}<Status value={p.state} /></span>} actions={<>{decide && p.recordedBy !== c.user.id && <><ActionButton action={decidePayment} input={{ id, approve: true }} confirm label="Approve" text="This posts the payment to the ledger and cashbook and issues a receipt." variant="default" done="Payment approved" /><ActionButton action={decidePayment} input={{ id, approve: false }} label="Reject" reason done="Payment rejected" /></>}{doc && <Button asChild variant="outline"><a href={`/api/pdf/receipt/${id}`} target="_blank" rel="noreferrer"><FileDown strokeWidth={1.5} />Receipt PDF</a></Button>}{p.state === "POSTED" && can(c, "payments.reverse") && <ActionButton action={reversePayment} input={{ id }} label="Reverse" text="Adds a reversal to the ledger and cashbook. The original payment and receipt stay on record." reason done="Payment reversed" />}</>}>
    {decide && p.recordedBy === c.user.id && <Sheet className="mb-6 px-5 py-4 text-sm text-amber">You recorded this payment, so another Owner or Accountant has to approve it.</Sheet>}
    {twin && <Sheet className="mb-6 px-5 py-4 text-sm text-red">The same proof file is attached to another payment. <Link className="underline" href={`/payments/${twin.id}`}>Open {twin.receipt ?? "it"}</Link></Sheet>}
    <Section><Sheet className="p-5"><Details items={[["Student", <Link key="s" className="link" href={`/students/${st.id}`}>{st.name}</Link>], ["Amount", <Money key="a" paisa={p.amountPaisa} />], ["Date", formatDate(p.date)], ["Method", m.name], ["Reference", p.reference], ["Challan", ch && <Link key="c" className="link" href={`/challans/${ch.id}`}>{ch.number}</Link>], ["Recorded", `${p.recordedByName}, ${formatInstant(p.createdAt, c.school.timezone)}`], ["Proof", proof && <a key="p" className="link" href={`/api/files/${proof.key}`} target="_blank" rel="noreferrer">{proof.name}</a>], ...(p.decidedByName ? [[p.state === "REJECTED" ? "Rejected by" : "Approved by", p.decidedByName] as [string, React.ReactNode]] : []), ...(p.decisionNote ? [["Reason", p.decisionNote] as [string, React.ReactNode]] : []), ...(p.note ? [["Note", p.note] as [string, React.ReactNode]] : [])]} /></Sheet></Section>
    {doc && <div className="overflow-x-auto rounded-lg border bg-well p-3 sm:p-6"><DocPage page={doc.pages[0]} className="mx-auto w-full min-w-[560px] max-w-3xl shadow-lift" /></div>}</Page>;
}
