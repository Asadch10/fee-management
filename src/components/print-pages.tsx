import type { Page } from "@/lib/docs/layout";
import { DocPage } from "./doc-view";
import { PrintBar } from "./print-bar";
/** Every printed document: the exact page size, one sheet per page, and a bar that stays off the paper. */
export function PrintPages({ pages }: { pages: Page[] }) {
  const p = pages[0];
  return <><style>{`@page{size:${p.w}mm ${p.h}mm;margin:0}@media print{.sheet{width:${p.w}mm;height:${p.h}mm;break-after:page;margin:0!important;box-shadow:none!important}}`}</style><PrintBar count={pages.length} />{pages.map((x, i) => <div key={i} className={`sheet mx-auto my-6 w-full shadow-lift print:max-w-none ${p.w > p.h ? "max-w-[1120px]" : "max-w-[800px]"}`}><DocPage page={x} className="block h-auto w-full" /></div>)}</>;
}
