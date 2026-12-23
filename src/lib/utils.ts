export { cn } from "cn";
export const newId = () => crypto.randomUUID();
export const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
/** 03001234567, +92 300 1234567 and 0300-1234567 all match. */
export const phoneKey = (s: string | null | undefined) => { const d = digits(s).replace(/^0092|^92/, "").replace(/^0/, ""); return d || null; };
export class AppError extends Error { constructor(message: string, readonly status = 400) { super(message); this.name = "AppError"; } }
