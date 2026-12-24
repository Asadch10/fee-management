import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";
const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex", display: "swap" });
export const metadata: Metadata = { title: { default: "Maktab, school fees and accounts", template: "%s | Maktab" }, description: "Fee challans, payments, salaries and monthly accounts for schools in Pakistan." };
export const viewport: Viewport = { themeColor: "#1f5a45" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={plex.variable}><body suppressHydrationWarning><Providers>{children}</Providers></body></html>;
}
