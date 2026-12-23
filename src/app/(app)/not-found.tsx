import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function NotFound() { return <div className="mx-auto max-w-lg px-6 py-24"><h1 className="text-2xl">Record not found</h1><p className="mb-6 mt-2 text-ink-2">It may belong to another school, or the link is old.</p><Button asChild variant="outline"><Link href="/dashboard">Go to the dashboard</Link></Button></div>; }
