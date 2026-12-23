import type { Metadata } from "next";
import { DocPage } from "@/components/doc-view";
import { PrintBar } from "@/components/print-bar";
import { challanPages } from "@/server/documents";
import { found, pageCtx } from "@/server/request";
import { recordPrint } from "@/server/services/challans";
export const metadata: Metadata = { title: "Print challans" };
export const dynamic = "force-dynamic";
export default async function Print({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const c = await pageCtx("fees.view"), ids = ((await searchParams).ids ?? "").split(",").filter(Boolean).slice(0, 60), doc = await found(recordPrint(c, ids).then((duplicates) => challanPages(c, ids, { duplicates }))), p = doc.pages[0];
  return <><style>{`@page{size:${p.w}mm ${p.h}mm;margin:0}@media print{.sheet{width:${p.w}mm;height:${p.h}mm;break-after:page;margin:0!important;box-shadow:none!important}}`}</style><PrintBar count={doc.pages.length} />{doc.pages.map((x, i) => <div key={i} className="sheet mx-auto my-6 w-full max-w-[1120px] shadow-lift print:max-w-none"><DocPage page={x} className="block h-auto w-full" /></div>)}</>;
}
