"use client";
import { useRouter } from "next/navigation";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
export function SignOut() { const router = useRouter(); return <Button variant="ghost" onClick={async () => { await signOut(); router.push("/login"); router.refresh(); }}>Sign out</Button>; }
