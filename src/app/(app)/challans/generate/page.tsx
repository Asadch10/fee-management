import type { Metadata } from "next";
import { Generate } from "@/components/challan-tools";
import { Page } from "@/components/page";
import { isMonth, monthOf } from "@/lib/dates";
import { classOptions } from "@/server/options";
import { studentBrief } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Generate challans" };
export default async function Gen({ searchParams }: { searchParams: Promise<{ month?: string; student?: string }> }) {
  const c = await pageCtx("challans.manage"), q = await searchParams, st = q.student ? await studentBrief(c, q.student) : null;
  return <Page title="Generate challans" back={{ href: "/challans", label: "Challans" }}><p className="-mt-3 mb-6 max-w-[62ch] text-ink-2">This makes drafts only. A student who already has a challan for the month is skipped, so it is safe to run again.</p><Generate today={c.today} classes={await classOptions(c)} month={q.month && isMonth(q.month) ? q.month : monthOf(c.today)} dueDay={c.settings.dueDay} preset={st ? [{ id: st.id, name: st.name }] : []} /></Page>;
}
