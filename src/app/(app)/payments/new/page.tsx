import type { Metadata } from "next";
import { PaymentForm } from "@/components/payment-form";
import { Page } from "@/components/page";
import { methodOptions } from "@/server/options";
import { studentBrief } from "@/server/queries";
import { pageCtx } from "@/server/request";
import { balances } from "@/server/services/challans";
import { openChallans } from "@/server/services/payments";
export const metadata: Metadata = { title: "Record payment" };
export default async function New({ searchParams }: { searchParams: Promise<{ student?: string; challan?: string; paid?: string }> }) {
  const c = await pageCtx("payments.record"), q = await searchParams, st = q.student ? await studentBrief(c, q.student) : null;
  const [methods, open, bal] = await Promise.all([methodOptions(c), st ? openChallans(c, st.id) : [], st ? balances(c, [st.id]) : null]), manual = !!q.paid && open.some((o) => o.id === q.challan);
  return <Page title={manual ? "Mark as paid" : "Record payment"} back={q.challan ? { href: `/challans/${q.challan}`, label: "Challan" } : { href: "/payments", label: "Payments" }}><PaymentForm student={st} open={open} owed={bal?.get(st?.id ?? "") ?? 0} challan={q.challan} manual={manual} today={c.today} threshold={c.settings.approvalThresholdPaisa} methods={methods.map(({ id, name, requiresReference, requiresProof }) => ({ id, name, requiresReference, requiresProof }))} /></Page>;
}
