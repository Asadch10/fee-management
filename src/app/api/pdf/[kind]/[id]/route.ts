import { renderPdf } from "@/lib/docs/pdf";
import { range, recoveryFilter } from "@/lib/filters";
import { AppError } from "@/lib/utils";
import { friendly } from "@/server/context";
import { challanPages, defaulterPages, imageLoader, receiptPages, slipPages, statementPages, voucherPages } from "@/server/documents";
import { getCtx } from "@/server/request";
import { recordPrint } from "@/server/services/challans";

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const ctx = await getCtx(); if (!ctx) return new Response("Sign in first", { status: 401 });
  const { kind, id } = await params, q = Object.fromEntries(new URL(req.url).searchParams);
  try {
    const doc = kind === "challan" ? await challanPages(ctx, id.split(",").slice(0, 60), { duplicates: await recordPrint(ctx, id.split(",").slice(0, 60)), copy: q.copy ? Number(q.copy) : undefined })
      : kind === "receipt" ? await receiptPages(ctx, id) : kind === "voucher" ? await voucherPages(ctx, id) : kind === "slip" ? await slipPages(ctx, id.split(",").slice(0, 60)) : kind === "defaulters" ? await defaulterPages(ctx, recoveryFilter(q)) : kind === "statement" ? await (({ from, to }) => statementPages(ctx, from, to))(range(q, ctx.today)) : null;
    if (!doc) return new Response("Not found", { status: 404 });
    return new Response((await renderPdf(doc.pages, imageLoader(ctx), doc.name)) as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `${q.download ? "attachment" : "inline"}; filename="${doc.name.replace(/[^\w.-]/g, "_")}.pdf"`, "cache-control": "private, no-store" } });
  } catch (raw) { const e = friendly(raw); if (e instanceof AppError) return new Response(e.message, { status: e.status }); throw e; }
}
