import type { Page } from "@/lib/docs/layout";
import { PT } from "@/lib/docs/layout";
/** Draws the same primitives the PDF uses. Arial and Helvetica share their metrics, so lines break in the same places. */
export function DocPage({ page, className, style }: { page: Page; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox={`0 0 ${page.w} ${page.h}`} className={className} style={{ fontFamily: "Helvetica, Arial, 'Liberation Sans', sans-serif", ...style }} role="img" aria-label="Document preview">
      <rect width={page.w} height={page.h} fill="#fff" />
      {page.items.map((i, n) => i.t === "text" ? <text key={n} x={i.x} y={i.y} fontSize={i.pt * PT} fontWeight={i.bold ? 700 : 400} textAnchor={i.align ?? "start"} fill={i.color} xmlSpace="preserve">{i.text}</text>
        : i.t === "line" ? <line key={n} x1={i.x1} y1={i.y1} x2={i.x2} y2={i.y2} stroke={i.color} strokeWidth={i.w} strokeDasharray={i.dash ? "1.4 1" : undefined} />
          : i.t === "rect" ? <rect key={n} x={i.x} y={i.y} width={i.w} height={i.h} fill={i.fill} />
            : <image key={n} href={/^(blob:|\/)/.test(i.key) ? i.key : `/api/files/${i.key}`} x={i.x} y={i.y} width={i.w} height={i.h} preserveAspectRatio={`${i.align === "end" ? "xMax" : i.align === "middle" ? "xMid" : "xMin"}YMid meet`} />)}
    </svg>
  );
}
