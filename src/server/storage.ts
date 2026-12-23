/* R2 when the FILES binding exists, otherwise Workers KV. Keys are written once and never reused, so KV's eventual consistency is safe here. */
export type FileStore = { put(key: string, bytes: Uint8Array, mime: string): Promise<void>; get(key: string): Promise<{ bytes: Uint8Array; mime: string } | null> };
export function fileStore(env: Pick<CloudflareEnv, "FILES" | "FILES_KV">): FileStore {
  const { FILES: r2, FILES_KV: kv } = env;
  return {
    async put(key, bytes, mime) {
      if (r2) await r2.put(key, bytes, { httpMetadata: { contentType: mime } });
      else if (kv) await kv.put(key, bytes as unknown as ArrayBuffer, { metadata: { mime } });
      else throw new Error("No file storage is configured");
    },
    async get(key) {
      const o = r2 ? await r2.get(key) : null;
      if (o) return { bytes: new Uint8Array(await o.arrayBuffer()), mime: o.httpMetadata?.contentType ?? "application/octet-stream" };
      if (!kv) return null;
      const v = await kv.getWithMetadata<{ mime: string }>(key, "arrayBuffer");
      return v.value ? { bytes: new Uint8Array(v.value), mime: v.metadata?.mime ?? "application/octet-stream" } : null;
    },
  };
}
