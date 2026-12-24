import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DraftEditor, DueDate, IssueButton, VoidButton } from "@/components/challan-tools";
import { DocPage } from "@/components/doc-view";
import { Details, Money, Page, Section, Sheet, Status } from "@/components/page";
import { formatDate, formatInstant, formatMonth } from "@/lib/dates";
import { can } from "@/server/context";
import { challanPages } from "@/server/documents";
import { found, pageCtx } from "@/server/request";
import { challanDetail } from "@/server/queries";
export const metadata: Metadata = { title: "Challan" };
export default async function Challan({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("fees.view"), { id } = await params, [d, doc] = await found(Promise.all([challanDetail(c, id), challanPages(c, [id])])), { ch, st, got, next, lateFee, status, version, templates, payments } = d, draft = ch.lifecycle === "DRAFT", manage = can(c, "challans.manage"), page = doc.pages[0];
  return <Page back={{ href: `/challans?month=${ch.month}`, label: `Challans for ${formatMonth(ch.month)}` }} title={<span className="flex flex-wrap items-center gap-3">{ch.number ?? "Draft challan"}<Status value={status} /></span>}
    actions={<>{draft && manage && <IssueButton id={id} />}{ch.lifecycle === "ISSUED" && got < ch.netPaisa && can(c, "payments.record") && <><Button asChild><Link href={`/payments/new?student=${st.id}&challan=${id}`}>Record payment</Link></Button><Button asChild variant="outline"><Link href={`/payments/new?student=${st.id}&challan=${id}&paid=1`}>Mark as paid</Link></Button></>}{!draft && <><Button asChild variant="outline"><a href={`/print/challans?ids=${id}`} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Print</a></Button><Button asChild variant="outline"><a href={`/api/pdf/challan/${id}?copy=0&download=1`}><FileDown strokeWidth={1.5} />Student copy</a></Button></>}{ch.lifecycle !== "VOID" && manage && <VoidButton id={id} draft={draft} />}</>}>
    {ch.lifecycle === "VOID" && <Sheet className="mb-6 px-5 py-4"><p>Void: {ch.voidReason}</p>{next && <Link className="link text-sm" href={`/challans/${next.id}`}>See the replacement, {next.number ?? "a draft"}</Link>}</Sheet>}
    {ch.lifecycle === "ISSUED" && <DueDate id={id} due={ch.dueDate} today={c.today} open={got < ch.netPaisa} manage={manage} lateFee={lateFee} />}
    <div className={draft && manage ? "grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]" : ""}>
      {draft && manage && <DraftEditor key={JSON.stringify([ch.lines, ch.discounts, ch.dueDate])} templates={templates} c={{ id, dueDate: ch.dueDate, templateId: ch.templateId, includePrevious: ch.includePrevious, notes: ch.notes, lines: ch.lines, discounts: ch.discounts }} />}
      <div className="min-w-0"><div className="overflow-x-auto rounded-lg border bg-well p-3 sm:p-5"><DocPage page={page} className={page.w > page.h ? `w-full shadow-lift ${draft ? "min-w-[560px]" : "min-w-[760px]"}` : "mx-auto w-full max-w-2xl shadow-lift"} /></div>{draft && <p className="mt-2 text-[13px] text-ink-3">Preview. The number is assigned, and the previous balance fixed, when you issue it.</p>}</div>
    </div>
    <Section className="mt-8"><Sheet className="p-5"><Details items={[["Student", <Link key="s" className="link" href={`/students/${st.id}`}>{st.name}</Link>], ["Billed", <Money key="b" paisa={ch.netPaisa} />], ["Paid", <Money key="p" paisa={got} />], ...(ch.lifecycle === "ISSUED" ? [] : [["Due", formatDate(ch.dueDate)] as [string, React.ReactNode]]), ...(ch.issuedAt ? [["Issued", formatInstant(ch.issuedAt, c.school.timezone)] as [string, React.ReactNode], ["Template", `Version ${version}`] as [string, React.ReactNode]] : [])]} /></Sheet></Section>
    {payments.length > 0 && <Section title="Payments against this challan"><Sheet className="divide-y">{payments.map((p) => <Link key={p.id} href={`/payments/${p.id}`} className="flex items-center gap-4 px-5 py-3 text-sm hover:bg-well"><span className="w-28">{formatDate(p.date)}</span><span className="flex-1">{p.receiptNo}</span><Status value={p.state} /><Money paisa={p.amountPaisa} /></Link>)}</Sheet></Section>}
  </Page>;
}
