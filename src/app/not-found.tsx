import Link from "next/link";
import { Logo } from "@/components/brand";
export default function NotFound() { return <main className="mx-auto max-w-lg px-6 py-24"><Logo /><h1 className="mt-10 text-2xl">That page is not here</h1><p className="mb-6 mt-2 text-ink-2">The record may belong to another school, or the link is old.</p><Link className="link" href="/dashboard">Go to the dashboard</Link></main>; }
