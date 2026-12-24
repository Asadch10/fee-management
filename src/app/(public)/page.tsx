import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { ChallanCopies } from "@/components/challan-copies";
import { DocPage } from "@/components/doc-view";
import { Money } from "@/components/page";
import { RegisterDemo } from "@/components/register-demo";
import { Button } from "@/components/ui/button";
import { DEFAULT_CONFIGS } from "@/lib/docs/config";
import { samplePages } from "@/lib/docs/sample";

const WRAP = "mx-auto w-full max-w-[1200px] px-5 sm:px-8", H2 = "text-[30px] leading-[1.15] tracking-[-0.015em] sm:text-[38px]";
const FEES: [string, number][] = [["Monthly tuition", 450000], ["Computer", 50000], ["Transport", 250000]];
const ALSO = [
  ["Families", "Brothers and sisters are linked, so one parent's dues show together and a sibling discount can apply by itself."],
  ["Unpaid fees", "See who owes, for which months and since when. Print the list or open it in Excel."],
  ["Salaries", "Prepare the month's salaries with advances and deductions, then record each payment."],
  ["Expenses", "Write down electricity, rent and repairs as they are paid, each under its own heading."],
  ["Month-end statement", "Fees, salaries and expenses come together in one statement, as PDF or Excel."],
  ["Staff logins", "The accountant, fee collector and teachers each see only their own work. Teachers never see money."],
];
const ASK = [
  ["What do I need to begin?", "Your school's name, address and phone number, and an email and password for yourself. After that, add one class and its monthly fee. You can add your logo and the other classes later."],
  ["Do I need to install anything?", "No. Maktab opens in the browser on a computer or a phone. It needs an internet connection."],
  ["Can we print on our own printer?", "Yes. All three copies of a challan fit on one A4 sheet, with lines to cut along. You can also save the student copy as a PDF and send it to a parent."],
  ["Can parents pay through Maktab?", "No. Parents pay as they do now, by cash, bank, JazzCash or Easypaisa. You can print your own QR code on the challan. Your office records the payment and gives a receipt."],
  ["What if someone makes a mistake?", "A wrong challan is cancelled and issued again. A wrong payment is reversed. Both stay on record with the person's name and the reason, so nothing disappears."],
  ["Can another school see our records?", "No. Each school's records are kept apart, and your staff see only what you allow."],
  ["Can I bring in students from Excel?", "Not yet. Students are added one at a time, so start with one class."],
];
function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return <div><h3 className="flex items-baseline gap-3 text-[22px] leading-7"><span className="tabular text-green">{n}</span>{title}</h3><p className="mt-2 max-w-[52ch] text-[16px] leading-7 text-ink-2">{children}</p></div>;
}
export default function Home() {
  const receipt = samplePages("receipt", { ...DEFAULT_CONFIGS.receipt, logo: { ...DEFAULT_CONFIGS.receipt.logo, show: false } }, { name: "Iqra Model School", address: "Street 7, Gulberg, Lahore", phone: "042 3571 0000", email: "", logoKey: null, signatureKey: null })[0];
  return <>
    <header className={`${WRAP} flex h-[72px] items-center justify-between gap-4`}><Logo /><nav aria-label="Main" className="flex items-center gap-1 sm:gap-2"><Button asChild variant="ghost" className="hidden md:inline-flex"><a href="#start">How it works</a></Button><Button asChild variant="ghost" className="hidden md:inline-flex"><a href="#questions">Questions</a></Button><Button asChild variant="ghost"><Link href="/login">Sign in</Link></Button><Button asChild><Link href="/register"><span>Register<span className="hidden sm:inline"> your school</span></span></Link></Button></nav></header>
    <main>
      <section className={`${WRAP} grid grid-cols-[minmax(0,1fr)] items-center gap-12 pb-20 pt-10 lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-24 lg:pt-6`}>
        <div><h1 className="text-[42px] leading-[1.06] tracking-[-0.025em] sm:text-[60px]">Send every fee challan and know who has paid</h1><p className="mt-6 max-w-[44ch] text-[18px] leading-8 text-ink-2">Maktab makes your school's monthly challans, records each payment and shows what is still to come</p><div className="mt-8 flex flex-wrap gap-3"><Button asChild size="lg" className="h-12 text-[15px]"><Link href="/register">Register your school</Link></Button><Button asChild size="lg" variant="outline" className="h-12 text-[15px]"><a href="#start">See how it works</a></Button></div></div>
        <div className="settle"><RegisterDemo /></div>
      </section>

      <section id="start" className="scroll-mt-4 border-t bg-sheet py-20 sm:py-28"><div className={WRAP}>
        <h2 className={`${H2} max-w-[22ch]`}>Four steps to your first month of fees</h2>
        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-14 md:grid-cols-2">
          <div><Step n={1} title="Add a class and its fees">Register your school, then enter what a class pays each month. Common fee headings are ready to use.</Step>
            <div className="mt-6 rounded-lg border bg-paper px-5 py-2"><p className="border-b py-3 font-medium">Class 5</p>{FEES.map(([l, p]) => <p key={l} className="flex justify-between py-2 first-of-type:pt-3"><span className="text-ink-2">{l}</span><Money paisa={p} /></p>)}<div className="perforation mt-2" /><p className="flex justify-between py-3 font-medium"><span>Each month</span><Money paisa={750000} /></p></div></div>
          <div><Step n={2} title="Admit your students">Enter the child's name, class and parents. If a brother or sister is already in the school, Maktab points it out.</Step>
            <dl className="mt-6 rounded-lg border bg-paper px-5 py-2"><div className="border-b py-3 font-medium"><dt className="sr-only">Student</dt><dd>Ayesha Khan</dd></div>{[["Class", "Class 5 Blue"], ["Father", "Imran Khan"], ["Brother", "Hamza Khan, Class 2"]].map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt className="text-ink-2">{k}</dt><dd>{v}</dd></div>)}<div className="perforation mt-2" /><div className="flex justify-between py-3 font-medium"><dt>Sibling discount</dt><dd><Money paisa={-75000} /></dd></div></dl></div>
        </div>
        <div className="mt-20"><Step n={3} title="Print the month's challans">Choose the class and the month. Every challan is filled in with the child's own fee, discount and past dues. Add your banking app's QR code and a WhatsApp number for payment screenshots, then print.</Step><div className="mt-8"><ChallanCopies /></div></div>
        <div className="mt-20 grid grid-cols-[minmax(0,1fr)] items-center gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]"><Step n={4} title="Receive fees and give receipts">Record cash, bank, JazzCash or Easypaisa, in full or in parts. Ayesha's father paid Rs 5,000 of Rs 8,750, so the receipt shows what is left.</Step><dl className="rounded-lg border bg-paper px-5 py-2 sm:hidden"><div className="flex justify-between border-b py-3 font-medium"><dt>Receipt</dt><dd>RCPT-2026-0031</dd></div>{[["Student", "Ayesha Khan"], ["Method", "Bank transfer"], ["Received", <Money key="r" paisa={500000} />]].map(([k, v]) => <div key={k as string} className="flex justify-between py-2"><dt className="text-ink-2">{k}</dt><dd>{v}</dd></div>)}<div className="perforation mt-2" /><div className="flex justify-between py-3 font-medium"><dt>Still to pay</dt><dd><Money paisa={375000} /></dd></div></dl><div className="hidden overflow-hidden rounded-lg border bg-sheet shadow-float sm:block" style={{ aspectRatio: `${receipt.w} / ${Math.min(receipt.h, 120)}` }}><DocPage page={receipt} className="block h-auto w-full" /></div></div>
      </div></section>

      <section className={`${WRAP} py-20 sm:py-28`}><h2 className={`${H2} max-w-[22ch]`}>The rest of the office work is here too</h2><dl className="mt-12 grid gap-x-16 md:grid-cols-2">{ALSO.map(([t, d]) => <div key={t} className="border-t py-6"><dt className="text-[17px] font-medium">{t}</dt><dd className="mt-1 max-w-[54ch] text-[16px] leading-7 text-ink-2">{d}</dd></div>)}</dl></section>

      <section id="questions" className="scroll-mt-4 border-t bg-sheet py-20 sm:py-28"><div className={`${WRAP} grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]`}><h2 className={H2}>Before you start</h2><div className="divide-y border-y">{ASK.map(([q, a], i) => <details key={q} open={i === 0} className="group"><summary className="flex min-h-16 list-none items-center justify-between gap-6 py-4 text-[17px] [&::-webkit-details-marker]:hidden">{q}<ChevronDown aria-hidden className="size-[18px] shrink-0 text-ink-3 transition-transform group-open:rotate-180" strokeWidth={1.5} /></summary><p className="max-w-[62ch] pb-6 text-[16px] leading-7 text-ink-2">{a}</p></details>)}</div></div></section>

      <section className="bg-green-deep text-paper"><div className={`${WRAP} flex flex-col items-start justify-between gap-8 py-16 sm:py-20 lg:flex-row lg:items-end`}><div><h2 className={`${H2} text-paper`}>Start with one class</h2><p className="mt-4 max-w-[48ch] text-[17px] leading-7 text-green-wash">Register, add the class and print its challans. Bring in the rest of the school when you are ready.</p></div><Button asChild size="lg" className="h-12 bg-paper text-[15px] text-green-deep hover:bg-green-wash"><Link href="/register">Register your school</Link></Button></div></section>
    </main>
    <footer className={`${WRAP} flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-ink-3`}><Logo /><p className="text-ink-3">Fees and accounts for schools in Pakistan</p></footer>
  </>;
}
