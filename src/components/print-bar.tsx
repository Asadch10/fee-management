"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
export function PrintBar({ count }: { count: number }) {
  useEffect(() => { const t = setTimeout(() => window.print(), 500); return () => clearTimeout(t); }, []);
  return <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b bg-sheet px-6 py-3"><p className="text-sm">{count} {count === 1 ? "page" : "pages"}. Print at 100% scale with no margins.</p><Button onClick={() => window.print()}>Print</Button></div>;
}
