import type { TemplateConfig } from "@/lib/docs/config";
import type { ChallanSnapshot } from "@/lib/docs/data";
import { layoutChallan } from "@/lib/docs/layout";
import { cn } from "@/lib/utils";
import { DocPage } from "./doc-view";
/** The first copy of a challan, cut from the full page exactly as it prints. */
export function CopyPreview({ config, snapshot, className }: { config: TemplateConfig; snapshot: ChallanSnapshot; className?: string }) {
  const n = config.copies.length, page = layoutChallan(config, snapshot, "CH-0001")[0];
  return <div className={cn("relative overflow-hidden rounded-md border bg-white", className)} style={{ aspectRatio: `${page.w / n} / ${page.h}` }}><DocPage page={page} className="absolute left-0 top-0 h-auto max-w-none" style={{ width: `${n * 100}%` }} /></div>;
}
