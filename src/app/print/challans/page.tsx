import type { Metadata } from "next";
import { PrintPages } from "@/components/print-pages";
import { challanPages } from "@/server/documents";
import { found, pageCtx } from "@/server/request";
import { recordPrint } from "@/server/services/challans";
export const metadata: Metadata = { title: "Print challans" };
export const dynamic = "force-dynamic";
export default async function Print({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const c = await pageCtx("fees.view"), ids = ((await searchParams).ids ?? "").split(",").filter(Boolean).slice(0, 60);
  return <PrintPages pages={(await found(recordPrint(c, ids).then((duplicates) => challanPages(c, ids, { duplicates })))).pages} />;
}
