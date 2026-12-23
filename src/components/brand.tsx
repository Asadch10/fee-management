import { cn } from "@/lib/utils";
/** An open register seen from the front: two pages that make an M, the right one perforated where a copy tears off. */
export function Mark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={className}>
      <path d="M3 6.2 16 13v15L3 21.2z" fill="currentColor" />
      <path d="M29 6.2 16 13v15l13-6.8z" fill="currentColor" opacity=".62" />
      <g fill="var(--sheet, #fff)"><circle cx="24.4" cy="11.3" r=".95" /><circle cx="24.4" cy="14.7" r=".95" /><circle cx="24.4" cy="18.1" r=".95" /><circle cx="24.4" cy="21.5" r=".95" /></g>
    </svg>
  );
}
export const Logo = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-2 text-green", className)}><Mark /><span className="text-[19px] font-semibold leading-none tracking-[-0.01em] text-ink">Maktab</span></span>
);
