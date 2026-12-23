"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export function StatementRange({ month, from, to }: { month: string; from: string; to: string }) {
  const [a, setA] = useState(from), [b, setB] = useState(to), router = useRouter();
  return <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3 text-[13px] text-ink-3"><label className="flex items-center gap-2">Month<Input type="month" className="w-44 bg-sheet text-ink" defaultValue={month} key={month} onChange={(e) => e.target.value && router.replace(`/statement?month=${e.target.value}`)} /></label><form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); router.replace(`/statement?from=${a}&to=${b}`); }}><label className="flex items-center gap-2">or from<Input type="date" required className="w-40 bg-sheet text-ink" value={a} max={b} onChange={(e) => setA(e.target.value)} /></label><label className="flex items-center gap-2">to<Input type="date" required className="w-40 bg-sheet text-ink" value={b} min={a} onChange={(e) => setB(e.target.value)} /></label><Button variant="outline">Show</Button></form></div>;
}
