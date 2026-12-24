import { DEFAULT_CONFIGS } from "@/lib/docs/config";
import { sampleChallan } from "@/lib/docs/sample";
import { layoutChallan } from "@/lib/docs/layout";
import { DocPage } from "./doc-view";
const TINT = ["var(--copy-white)", "var(--copy-pink)", "var(--copy-yellow)"];
/** The real layout engine, one part of the page per copy, on the three papers a triplicate book uses. */
export function ChallanCopies() {
  const s = sampleChallan({ name: "Iqra Model School", address: "Street 7, Gulberg, Lahore", phone: "042 3571 0000", email: "", logoKey: null, signatureKey: null }), c = { ...DEFAULT_CONFIGS.challan, logo: { ...DEFAULT_CONFIGS.challan.logo, show: false } }, page = layoutChallan(c, s, "CH-2026-0042")[0], w = page.w / 3;
  return <figure><div className="flex snap-x overflow-x-auto rounded-lg border bg-rule shadow-float md:grid md:grid-cols-3 md:overflow-hidden">{TINT.map((bg, i) => <div key={i} className="relative w-[82%] shrink-0 snap-center overflow-hidden md:w-auto" style={{ background: bg, aspectRatio: `${w} / ${page.h}` }}><DocPage page={page} className="absolute left-0 top-0 h-auto w-[300%] max-w-none mix-blend-multiply" style={{ marginLeft: `-${i * 100}%` }} /></div>)}</div><figcaption className="mt-3 text-[13px] text-ink-3">A sample challan with student, school and accounts copies. Sample names and figures.</figcaption></figure>;
}
