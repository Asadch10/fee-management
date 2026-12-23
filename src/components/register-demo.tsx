"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Money } from "./page";
/** Invented pupils. The public page's working sample: nothing here is saved. */
const PUPILS = [
  { name: "Ayesha Khan", father: "Imran Khan", paisa: 875000 }, { name: "Bilal Ahmed", father: "Tariq Ahmed", paisa: 500000, paid: true }, { name: "Hira Saleem", father: "Saleem Anwar", paisa: 750000 },
  { name: "Omar Farooq", father: "Farooq Aziz", paisa: 500000, paid: true }, { name: "Zainab Ali", father: "Ali Raza", paisa: 675000 },
];
const START = PUPILS.flatMap((p, i) => (p.paid ? [i] : [])), TOTAL = PUPILS.reduce((a, p) => a + p.paisa, 0);
export function RegisterDemo() {
  const [paid, setPaid] = useState(START), got = paid.reduce((a, i) => a + PUPILS[i].paisa, 0), due = TOTAL - got, touched = paid.length > START.length;
  return <figure>
    <div className="overflow-hidden rounded-xl border bg-sheet shadow-float">
      <div className="px-5 pt-5 sm:px-6"><div className="flex items-baseline justify-between gap-4"><p className="text-[17px] font-medium">Class 5 Blue</p><p className="text-sm text-ink-3">December 2026</p></div>
        <dl className="mt-4 grid grid-cols-2 gap-4" aria-live="polite"><div><dt className="text-[13px] text-ink-3">Received</dt><dd className="text-[26px] leading-9 text-green-deep"><Money paisa={got} /></dd></div><div><dt className="text-[13px] text-ink-3">Still to come</dt><dd className="text-[26px] leading-9"><Money paisa={due} /></dd></div></dl>
        <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-sm bg-well"><div className="h-full w-full origin-left bg-green transition-transform duration-300 ease-out" style={{ transform: `scaleX(${got / TOTAL})` }} /></div>
      </div>
      <div className="perforation mx-5 mt-5 sm:mx-6" />
      <ul className="divide-y px-5 sm:px-6">{PUPILS.map((p, i) => { const done = paid.includes(i); return <li key={p.name} className="flex h-16 items-center gap-3">
        <div className="min-w-0 flex-1"><p className="truncate">{p.name}</p><p className="truncate text-[13px] text-ink-3">{done ? `RCPT-2026-00${31 + paid.indexOf(i)}` : `Father ${p.father}`}</p></div>
        <Money paisa={p.paisa} className="text-right" />
        <button type="button" aria-disabled={done} aria-label={done ? `${p.name}, paid` : `Receive fee from ${p.name}`} onClick={() => !done && setPaid([...paid, i])} className={cn("inline-flex h-10 w-[104px] shrink-0 items-center justify-center gap-1.5 rounded-md text-sm transition-colors", done ? "cursor-default bg-green-wash text-green-deep" : "border border-rule-strong font-medium hover:bg-well")}>{done ? <><Check className="size-4" strokeWidth={1.5} />Paid</> : "Receive fee"}</button>
      </li>; })}</ul>
    </div>
    <figcaption className="mt-3 flex min-h-6 justify-between gap-4 text-[13px] text-ink-3"><span>{!due ? "Everyone in Class 5 has paid" : touched ? "The totals and receipt number follow each payment" : "Try it: press Receive fee. Sample names, nothing is saved"}</span>{touched && <button type="button" className="link shrink-0" onClick={() => setPaid(START)}>Start again</button>}</figcaption>
  </figure>;
}
