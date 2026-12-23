"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, ChartNoAxesColumn, FileText, History, LayoutDashboard, LogOut, Menu, Receipt, ReceiptText, Settings, SquarePen, UserRound, Users, UsersRound, Wallet } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/actions";
import { cn } from "@/lib/utils";
import { Logo } from "./brand";

const NAV: { label?: string; items: [string, string, typeof Users, string[]][] }[] = [
  { items: [["/dashboard", "Dashboard", LayoutDashboard, []]] },
  { label: "Students", items: [["/students", "Students", UserRound, ["students.view"]], ["/families", "Families", UsersRound, ["families.manage", "fees.view"]]] },
  { label: "Fees", items: [["/challans", "Challans", ReceiptText, ["fees.view"]], ["/payments", "Payments", Wallet, ["payments.view"]], ["/recovery", "Recovery", History, ["reports.view"]]] },
  { label: "Accounts", items: [["/staff", "Staff and salaries", Users, ["staff.view"]], ["/expenses", "Expenses", Receipt, ["expenses.manage", "reports.view"]], ["/cashbook", "Cashbook", BookOpen, ["cashbook.view"]], ["/statement", "Statement", ChartNoAxesColumn, ["reports.view"]]] },
  { label: "School", items: [["/templates", "Templates", SquarePen, ["templates.edit"]], ["/settings", "Settings", Settings, ["settings.manage", "roles.manage"]], ["/audit", "Audit log", FileText, ["audit.view"]]] },
];
function Nav({ permissions, school, user, onGo }: { permissions: string[]; school: { name: string; code: string }; user: { name: string; role: string }; onGo?: () => void }) {
  const path = usePathname(), router = useRouter();
  return (
    <div className="flex h-full flex-col px-3 py-4">
      <Link href="/dashboard" onClick={onGo} className="mb-4 rounded-md px-2 py-1"><Logo /></Link>
      <div className="px-2"><p className="truncate text-sm">{school.name}</p><p className="text-[13px] text-ink-3">{school.code}</p></div>
      <div className="perforation mx-2 mt-4" aria-hidden />
      <nav aria-label="Main" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4">
        {NAV.map((g, n) => { const items = g.items.filter(([, , , p]) => !p.length || p.some((x) => permissions.includes(x))); if (!items.length) return null; return (
          <div key={n} className={g.label ? "mt-5" : "mt-3"}>{g.label && <p className="mb-1 px-2 text-[13px] text-ink-3">{g.label}</p>}
            <ul className="space-y-0.5">{items.map(([href, label, Icon]) => { const on = path === href || path.startsWith(href + "/"); return <li key={href}><Link href={href} onClick={onGo} aria-current={on ? "page" : undefined} className={cn("flex h-9 items-center gap-2.5 rounded-md px-2 text-sm transition-colors duration-150", on ? "bg-green-wash text-green-deep" : "text-ink-2 hover:bg-well hover:text-ink")}><Icon className="size-[18px] shrink-0" strokeWidth={1.5} />{label}</Link></li>; })}</ul></div>); })}
      </nav>
      <div className="flex items-center gap-2 border-t px-2 pt-3"><div className="min-w-0 flex-1"><p className="truncate text-sm">{user.name}</p><p className="truncate text-[13px] text-ink-3">{user.role}</p></div>
        <Button variant="ghost" size="icon" aria-label="Sign out" onClick={async () => { await signOut(); router.push("/login"); router.refresh(); }}><LogOut strokeWidth={1.5} className="size-[18px]" /></Button></div>
    </div>
  );
}
export function Shell({ children, ...p }: { children: React.ReactNode; permissions: string[]; school: { name: string; code: string }; user: { name: string; role: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-sheet focus:px-3 focus:py-2">Skip to content</a>
      <aside className="no-print sticky top-0 hidden h-dvh border-r bg-sheet lg:block"><Nav {...p} /></aside>
      <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-sheet px-4 lg:hidden"><Link href="/dashboard"><Logo /></Link>
        <Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild><Button variant="ghost" size="icon-lg" aria-label="Open menu"><Menu strokeWidth={1.5} className="size-5" /></Button></SheetTrigger><SheetContent side="left" className="w-72 p-0" aria-describedby={undefined}><SheetTitle className="sr-only">Menu</SheetTitle><Nav {...p} onGo={() => setOpen(false)} /></SheetContent></Sheet></header>
      <main id="main" className="min-w-0">{children}</main>
    </div>
  );
}
