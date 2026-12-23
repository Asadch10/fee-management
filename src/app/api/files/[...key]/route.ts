import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { can } from "@/server/context";
import { getCtx } from "@/server/request";
import { READ } from "@/server/uploads";

export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const ctx = await getCtx(), key = (await params).key.join("/"), no = new Response("Not found", { status: 404 });
  if (!ctx || !key.startsWith(ctx.db.tenantId + "/")) return no;
  const row = await ctx.db.find(s.files, eq(s.files.key, key));
  if (!row) return no;
  const ps = READ[row.kind]; if (!ps || (ps.length && !ps.some((p) => can(ctx, p)))) return no;
  const f = await ctx.files.get(key); if (!f) return no;
  return new Response(f.bytes as BodyInit, { headers: { "content-type": row.mime, "cache-control": "private, max-age=86400, immutable", "content-disposition": `inline; filename="${row.name.replace(/[^\w. -]/g, "_")}"`, "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" } });
}
