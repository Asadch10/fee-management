import { AppError } from "@/lib/utils";
import { run } from "@/server/action";
import { getCtx } from "@/server/request";
import { isUploadKind, saveUpload } from "@/server/uploads";

export async function POST(req: Request) {
  const o = req.headers.get("origin");
  if (o && new URL(o).host !== req.headers.get("host")) return Response.json({ ok: false, error: "Blocked" }, { status: 403 });
  return Response.json(await run(async () => {
    const ctx = await getCtx(); if (!ctx) throw new AppError("Your session ended. Sign in again.", 401);
    if (Number(req.headers.get("content-length") ?? 0) > 6_000_000) throw new AppError("Files can be up to 5 MB");
    const f = await req.formData(), file = f.get("file"), kind = f.get("kind");
    if (!(file instanceof File) || !isUploadKind(kind)) throw new AppError("Choose a file");
    return saveUpload(ctx, kind, file.name, new Uint8Array(await file.arrayBuffer()));
  }));
}
