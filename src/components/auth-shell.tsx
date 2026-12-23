import Link from "next/link";
import { DEFAULT_CONFIGS } from "@/lib/docs/config";
import type { SchoolBlock } from "@/lib/docs/data";
import { layoutChallan } from "@/lib/docs/layout";
import { sampleChallan } from "@/lib/docs/sample";
import { cn } from "@/lib/utils";
import { Logo } from "./brand";
import { DocPage } from "./doc-view";
export const SAMPLE_SCHOOL: SchoolBlock = { name: "Iqra Model School", address: "Street 7, Gulberg, Lahore", phone: "042 3571 0000", email: "", logoKey: null, signatureKey: null };
const COPIES = [["var(--copy-yellow)", "rotate-[7deg] translate-x-[9%] translate-y-[1%]"], ["var(--copy-pink)", "rotate-[3.5deg] translate-x-[4.5%]"], ["var(--copy-white)", ""]] as const;
/** A triplicate challan as it leaves the book: the student copy on top, the school and accounts copies behind. Drawn by the real layout engine. */
export function ChallanFan({ school, className }: { school: SchoolBlock; className?: string }) {
  const page = layoutChallan(DEFAULT_CONFIGS.challan, sampleChallan(school), "CH-2026-0001")[0];
  return <div aria-hidden className={cn("relative", className)} style={{ aspectRatio: `${page.w / 3} / ${page.h}` }}>{COPIES.map(([bg, pose], i) => <div key={bg} className={cn("absolute inset-0 origin-bottom-left overflow-hidden rounded-md shadow-float", pose)} style={{ background: bg }}><DocPage page={page} className="absolute left-0 top-0 h-auto w-[300%] max-w-none mix-blend-multiply" style={{ marginLeft: `-${(2 - i) * 100}%` }} /></div>)}</div>;
}
/** Sign in and registration share one page: the form on paper, the challan on board green. */
export function AuthShell({ title, text, other, children, asideTitle, asideText, school }: { title: string; text: string; other: React.ReactNode; children: React.ReactNode; asideTitle: string; asideText: string; school: SchoolBlock }) {
  return <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-14"><header className="flex h-10 items-center justify-between gap-4"><Link href="/" aria-label="Maktab home"><Logo /></Link><div className="text-sm text-ink-2">{other}</div></header>
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-12"><h1 className="text-[34px] leading-[1.12] tracking-[-0.02em] sm:text-[40px]">{title}</h1><p className="mb-9 mt-3 text-[16px] leading-7 text-ink-2">{text}</p><div className="[&_input:not([type=checkbox])]:h-12 [&_input]:bg-sheet [&_input]:text-base [&_select]:h-12 [&_select]:bg-sheet [&_textarea]:bg-sheet [&_textarea]:text-base">{children}</div></main></div>
    <aside className="hidden overflow-hidden bg-green-deep lg:sticky lg:top-0 lg:block lg:h-dvh"><div className="settle mx-auto flex h-full w-full max-w-[560px] flex-col px-12 pt-20 xl:pt-24"><h2 className="max-w-[18ch] text-[30px] leading-[1.15] tracking-[-0.015em] text-paper">{asideTitle}</h2><p className="mt-3 max-w-[42ch] text-[16px] leading-7 text-green-wash">{asideText}</p><ChallanFan school={school} className="mt-12 w-[84%] max-w-[420px] shrink-0" /></div></aside>
  </div>;
}
