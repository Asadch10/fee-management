import type { Metadata } from "next";
import { PrintPages } from "@/components/print-pages";
import { slipPages } from "@/server/documents";
import { found, pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Print salary slips" };
export const dynamic = "force-dynamic";
export default async function Print({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const c = await pageCtx("staff.view"), ids = ((await searchParams).ids ?? "").split(",").filter(Boolean).slice(0, 60);
  return <PrintPages pages={(await found(slipPages(c, ids))).pages} />;
}
