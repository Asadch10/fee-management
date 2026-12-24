"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export function StatementRange({ month, from, to }: { month: string; from: string; to: string }) {
  const [a, setA] = useState(from), [b, setB] = useState(to), router = useRouter();
  const name = "mb-1 block text-[13px] text-ink-3";
  return <div className="mb-8 grid grid-cols-2 items-end gap-3 rounded-lg border bg-sheet p-4 sm:flex sm:flex-wrap"><label className="col-span-2 sm:w-40"><span className={name}>Month</span><Input type="month" defaultValue={month} key={month} onChange={(e) => e.target.value && router.replace(`/statement?month=${e.target.value}`)} /></label><form className="contents" onSubmit={(e) => { e.preventDefault(); router.replace(`/statement?from=${a}&to=${b}`); }}><label className="min-w-0 sm:w-40"><span className={name}>Or from</span><Input type="date" required value={a} max={b} onChange={(e) => setA(e.target.value)} /></label><label className="min-w-0 sm:w-40"><span className={name}>To</span><Input type="date" required value={b} min={a} onChange={(e) => setB(e.target.value)} /></label><Button variant="outline">Show</Button></form></div>;
}
