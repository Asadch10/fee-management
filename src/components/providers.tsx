"use client";
import Link from "next/link";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={neutralTheme} mode="light"><LinkProvider component={Link}><TooltipProvider delayDuration={600}>{children}</TooltipProvider></LinkProvider>
      <Toaster position="bottom-right" toastOptions={{ style: { background: "var(--ink)", color: "var(--paper)", border: "none", borderRadius: 8, fontFamily: "inherit" } }} /></Theme>
  );
}
