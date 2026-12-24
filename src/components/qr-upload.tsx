"use client";
import { useRef, useState } from "react";
import { QrCode } from "lucide-react";
import type { Result } from "@/server/action";
import { Button } from "@/components/ui/button";
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("image"))), "image/png"));
/** Finds the code inside a screenshot and cuts it out with a quiet border, so a whole phone screen does not end up on the challan. */
async function crop(file: File): Promise<Blob | null> {
  const [{ default: jsQR }, img] = await Promise.all([import("jsqr"), createImageBitmap(file)]);
  for (const max of [1400, 900, 500]) {
    const k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k), c = canvas(w, h), g = c.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const hit = jsQR(g.getImageData(0, 0, w, h).data, w, h); if (!hit) continue;
    const L = hit.location, xs = [L.topLeftCorner, L.topRightCorner, L.bottomLeftCorner, L.bottomRightCorner].map((p) => p.x / k), ys = [L.topLeftCorner, L.topRightCorner, L.bottomLeftCorner, L.bottomRightCorner].map((p) => p.y / k);
    const x = Math.min(...xs), y = Math.min(...ys), side = Math.max(Math.max(...xs) - x, Math.max(...ys) - y), out = canvas(720, 720), o = out.getContext("2d")!, edge = 48;
    o.fillStyle = "#fff"; o.fillRect(0, 0, 720, 720); o.imageSmoothingQuality = "high"; o.drawImage(img, x, y, side, side, edge, edge, 720 - edge * 2, 720 - edge * 2);
    const check = jsQR(o.getImageData(0, 0, 720, 720).data, 720, 720);
    return check?.data === hit.data ? png(out) : null;
  }
  return null;
}
export function QrUpload({ id, value, onDone }: { id: string; value: string | null; onDone: (key: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  async function send(f: File) {
    setBusy(true); setNote(null);
    try {
      const b = await crop(f).catch(() => null);
      if (!b) { setNote({ bad: true, text: "No QR code could be read in that picture. Save the code from your banking app again, or crop the screenshot closer to it." }); return; }
      const d = new FormData(); d.set("file", new File([b], "payment-qr.png", { type: "image/png" })); d.set("kind", "qr");
      const r = (await (await fetch("/api/upload", { method: "POST", body: d })).json()) as Result<{ key: string }>;
      if (!r.ok) setNote({ bad: true, text: r.error }); else { onDone(r.data.key); setNote({ bad: false, text: "Code found and checked. Scan it once with your phone before you print." }); }
    } catch { setNote({ bad: true, text: "The upload failed. Check your connection and try again." }); } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  }
  return <div className="flex items-start gap-4"><div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-sheet">{value ? <img src={`/api/files/${value}`} alt="Payment QR code" className="size-full" /> : <QrCode aria-hidden className="size-8 text-ink-3" strokeWidth={1.25} />}</div>
    <div className="min-w-0 flex-1"><input ref={ref} id={id} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => ref.current?.click()}>{busy ? "Reading the code…" : value ? "Replace" : "Choose picture"}</Button>{value && <Button type="button" variant="ghost" disabled={busy} onClick={() => { onDone(null); setNote(null); }}>Remove</Button>}</div>
      <p role={note?.bad ? "alert" : "status"} className={`mt-2 text-[13px] ${note?.bad ? "text-red" : "text-ink-3"}`}>{note?.text ?? "A screenshot from your banking app is fine. The code is cut out for you."}</p></div></div>;
}
