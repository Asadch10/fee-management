import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/utils";
import { friendly, type Ctx } from "./context";
import { getCtx } from "./request";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };
export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await fn() }; } catch (raw) {
    if (raw instanceof z.ZodError) { const fields = Object.fromEntries(raw.issues.map((i) => [i.path.join("."), i.message])); return { ok: false, error: raw.issues[0]?.message ?? "Check the form", fields }; }
    const e = friendly(raw);
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong and nothing was saved. Try again." };
  }
}
/** Every server action: signed in, input parsed on the server, then the service checks the permission itself. */
export function act<S extends z.ZodType, T>(schema: S, fn: (ctx: Ctx, input: z.output<S>) => Promise<T>) {
  return async (input: unknown): Promise<Result<T>> => run(async () => {
    const ctx = await getCtx();
    if (!ctx) throw new AppError("Your session ended. Sign in again.", 401);
    return fn(ctx, schema.parse(input));
  });
}
