"use client";
import { Button } from "@/components/ui/button";
export default function Error({ reset }: { error: Error; reset: () => void }) { return <div className="mx-auto max-w-lg px-6 py-24"><h1 className="text-2xl">This page did not load</h1><p className="mb-6 mt-2 text-ink-2">Nothing was changed. Try again, and if it keeps happening, go back and open the record from its list.</p><Button onClick={reset}>Try again</Button></div>; }
