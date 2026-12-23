import Link from "next/link";
import { Logo } from "@/components/brand";
import { ChallanCopies } from "@/components/challan-copies";
import { Button } from "@/components/ui/button";
const PARTS = [
  ["Bill a whole class at once", "Choose a class and a month. Maktab drafts every challan with each child's own fee, discounts and previous balance. You check them, then issue and print them together."],
  ["Know who has paid", "Record cash, bank, JazzCash or Easypaisa payments, in full or in parts. Each one gets a numbered receipt, and large ones wait for a second person."],
  ["See brothers and sisters together", "Link children of one family to see their fees and dues in one place. Sibling discounts apply on their own."],
  ["Close the month", "Salaries, bills and fees meet in one cashbook. The monthly statement comes out as PDF or Excel."],
];
export default function Home() {
  return <>
    <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-6"><Logo /><nav className="flex items-center gap-2"><Button asChild variant="ghost"><Link href="/login">Sign in</Link></Button><Button asChild className="hidden sm:inline-flex"><Link href="/register">Register your school</Link></Button></nav></header>
    <main>
      <section className="mx-auto w-full max-w-[1200px] px-6 pb-16 pt-12 sm:pt-16"><h1 className="max-w-[16ch] text-[40px] leading-[1.08] tracking-[-0.022em] sm:text-[56px]">School fees, from challan to cashbook</h1><p className="mt-5 max-w-[52ch] text-[17px] leading-7 text-ink-2">Maktab prints your fee challans, keeps track of who has paid, and closes the month's accounts</p><div className="mt-8 flex flex-wrap gap-3"><Button asChild size="lg"><Link href="/register">Register your school</Link></Button><Button asChild size="lg" variant="outline"><Link href="/login">Sign in</Link></Button></div>
        <div className="mt-12 settle"><ChallanCopies /></div></section>
      <section className="border-t bg-sheet"><div className="mx-auto grid w-full max-w-[1200px] gap-x-16 gap-y-10 px-6 py-20 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"><h2 className="text-[28px] leading-tight tracking-[-0.01em]">What the office does each month</h2><dl className="divide-y">{PARTS.map(([t, d]) => <div key={t} className="grid gap-2 py-6 first:pt-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:gap-8"><dt className="text-[17px]">{t}</dt><dd className="text-ink-2">{d}</dd></div>)}</dl></div></section>
      <section className="mx-auto w-full max-w-[1200px] px-6 py-20"><h2 className="max-w-[24ch] text-[28px] leading-tight tracking-[-0.01em]">Nothing is erased, so the books always add up</h2><p className="mt-4 max-w-[62ch] text-ink-2">A wrong challan is voided and issued again. A wrong payment is reversed. Both stay on record with the name of the person and the reason. Each school's records are kept apart, and staff see only what their role allows.</p><Button asChild className="mt-8" size="lg"><Link href="/register">Register your school</Link></Button></section>
    </main>
    <footer className="border-t"><div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-ink-3"><Logo /><p>Fees and accounts for schools in Pakistan</p></div></footer>
  </>;
}
