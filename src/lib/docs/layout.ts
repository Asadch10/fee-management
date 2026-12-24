/* One layout engine for screen, print and PDF. Every document becomes pages of primitives in millimetres,
 * so the preview, the printout and the PDF cannot drift apart, and a reprint is a pure function of its snapshot. */
import { formatAmount, formatMoney, rupeesInWords } from "../money";
import { formatDate, formatMonth } from "../dates";
import { DEFAULT_CONFIGS, type TemplateConfig } from "./config";
import type { ChallanSnapshot, DefaultersData, PaymentBlock, ReceiptSnapshot, SchoolBlock, StatementData, VoucherSnapshot } from "./data";

export type Item =
  | { t: "text"; x: number; y: number; pt: number; text: string; bold?: boolean; align?: "start" | "middle" | "end"; color: string }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; w: number; color: string; dash?: boolean }
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { t: "image"; x: number; y: number; w: number; h: number; key: string; align: "start" | "middle" | "end" };
export type Page = { w: number; h: number; items: Item[] };

export const PT = 0.352778;
const INK = "#1d2321", SOFT = "#56605b", RULE = "#c9cfcb", TINT = "#eff3f0";
const R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
/** Text width in mm using the Helvetica metrics that PDF and Arial share. */
export function textWidth(s: string, pt: number, bold = false) {
  let w = 0;
  for (const ch of s) w += (bold ? B : R)[ch.charCodeAt(0) - 32] ?? 556;
  return (w / 1000) * pt * PT;
}
export function fit(s: string, max: number, pt: number, bold = false) {
  if (textWidth(s, pt, bold) <= max) return s;
  let out = s;
  while (out.length > 1 && textWidth(out + "...", pt, bold) > max) out = out.slice(0, -1);
  return out.trimEnd() + "...";
}
export function wrap(s: string, max: number, pt: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of s.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && textWidth(next, pt, bold) > max) { out.push(line); line = word; } else line = next;
    }
    out.push(fit(line, max, pt, bold));
  }
  return out;
}
class Pen {
  items: Item[] = [];
  constructor(readonly accent: string, readonly dx = 0, readonly dy = 0) {}
  text(x: number, y: number, pt: number, text: string, o: { bold?: boolean; align?: "start" | "middle" | "end"; color?: string } = {}) {
    if (text) this.items.push({ t: "text", x: x + this.dx, y: y + this.dy, pt, text, bold: o.bold, align: o.align ?? "start", color: o.color ?? INK });
  }
  line(x1: number, y1: number, x2: number, y2: number, o: { w?: number; color?: string; dash?: boolean } = {}) {
    this.items.push({ t: "line", x1: x1 + this.dx, y1: y1 + this.dy, x2: x2 + this.dx, y2: y2 + this.dy, w: o.w ?? 0.2, color: o.color ?? RULE, dash: o.dash });
  }
  rect(x: number, y: number, w: number, h: number, fill = TINT) { this.items.push({ t: "rect", x: x + this.dx, y: y + this.dy, w, h, fill }); }
  image(x: number, y: number, w: number, h: number, key: string, align: "start" | "middle" | "end") { this.items.push({ t: "image", x: x + this.dx, y: y + this.dy, w, h, key, align }); }
}
const label = (c: TemplateConfig, k: string) => c.sections[k] ?? "";

function letterhead(p: Pen, c: TemplateConfig, s: SchoolBlock, x: number, y: number, w: number, k = 1): number {
  const name = c.schoolName || s.name, addr = c.schoolAddress || s.address, size = c.logo.sizeMm * k;
  const hasLogo = c.logo.show && !!s.logoKey, pos = c.logo.position;
  let tx = x, tw = w, ty = y, align: "start" | "middle" | "end" = pos === "center" ? "middle" : pos === "right" && hasLogo ? "start" : "start";
  if (hasLogo) {
    if (pos === "left") { p.image(x, y, size, size, s.logoKey!, "start"); tx = x + size + 3; tw = w - size - 3; }
    else if (pos === "right") { p.image(x + w - size, y, size, size, s.logoKey!, "end"); tw = w - size - 3; }
    else { p.image(x + w / 2 - size / 2, y, size, size, s.logoKey!, "middle"); ty = y + size + 1; }
  }
  if (align === "middle") tx = x + w / 2;
  let cy = ty + 4;
  for (const l of wrap(name, tw, 11 * k, true).slice(0, 2)) { p.text(tx, cy, 11 * k, l, { bold: true, align, color: p.accent }); cy += 4.6 * k; }
  for (const l of wrap(addr, tw, 7.5 * k).slice(0, 2)) { p.text(tx, cy, 7.5 * k, l, { align, color: SOFT }); cy += 3.3 * k; }
  p.text(tx, cy, 7.5 * k, fit([s.phone, s.email].filter(Boolean).join("  "), tw, 7.5 * k), { align, color: SOFT }); cy += 3.3 * k;
  for (const l of c.headerText ? wrap(c.headerText, tw, 7.5 * k).slice(0, 2) : []) { p.text(tx, cy, 7.5 * k, l, { align, color: SOFT }); cy += 3.3 * k; }
  return Math.max(cy, hasLogo && pos !== "center" ? y + size + 2 : 0);
}
function signature(p: Pen, c: TemplateConfig, s: SchoolBlock, right: number, y: number) {
  if (!c.signature.show) return;
  if (c.signature.image && s.signatureKey) p.image(right - 36, y - 12, 36, 11, s.signatureKey, "end");
  p.line(right - 40, y, right, y, { color: SOFT });
  p.text(right, y + 3.4, 7.5, c.signature.text, { align: "end", color: SOFT });
}

/* ---------- challan ---------- */
function challanCopy(c: TemplateConfig, s: ChallanSnapshot, number: string, copy: string, x0: number, w: number, h: number, duplicate: boolean, k: number): { items: Item[]; bottom: number } {
  const pre = c.page.layout === "preprinted";
  const p = new Pen(c.accent, x0 + (pre ? c.page.offsetXmm : 0), pre ? c.page.offsetYmm : 0);
  const pad = 7, x = pad, r = w - pad, iw = w - pad * 2;
  let y = 8;
  if (!pre) {
    p.text(x, y + 2, 7.5, copy, { color: SOFT });
    if (duplicate) p.text(r, y + 2, 7.5, "Duplicate", { bold: true, align: "end", color: "#8a2f2b" });
    y = letterhead(p, c, s.school, x, y + 5, iw) + 1;
    p.line(x, y, r, y, { w: 0.5, color: c.accent });
    p.text(x, y + 6, 11, c.title, { bold: true });
  } else { if (duplicate) p.text(r, y + 2, 7.5, "Duplicate", { bold: true, align: "end" }); y += 29; }
  y += 11 * k;
  const v: Record<string, string> = { number, month: formatMonth(s.month), studentName: s.student.name, fatherName: s.student.fatherName, admissionNo: s.student.admissionNo, studentCode: s.student.code, className: s.student.className, section: s.student.section, issueDate: formatDate(s.issueDate), dueDate: formatDate(s.dueDate) };
  for (const f of c.fields) {
    if (!f.show) continue;
    if (!pre) p.text(x, y, 8, fit(f.label, 27, 8), { color: SOFT });
    p.text(x + 29, y, 8.5, fit(v[f.key] || "-", iw - 29, 8.5, true), { bold: true });
    y += 4.7 * k;
  }
  y += 1.5 * k;
  if (!pre) {
    p.rect(x, y - 3.2, iw, 5.4);
    p.text(x + 1.5, y + 0.6, 7.5, label(c, "charges"), { bold: true }); p.text(r - 1.5, y + 0.6, 7.5, label(c, "amount"), { bold: true, align: "end" });
  }
  y += 6 * k;
  const row = (l: string, amt: string, o: { bold?: boolean; soft?: boolean } = {}) => {
    p.text(x + 1.5, y, 8.5, fit(l, iw - 28, 8.5, o.bold), { bold: o.bold, color: o.soft ? SOFT : INK });
    p.text(r - 1.5, y, 8.5, amt, { bold: o.bold, align: "end", color: o.soft ? SOFT : INK });
    y += 4.7 * k;
  };
  for (const l of s.lines) row(l.label, formatAmount(l.amountPaisa));
  for (const d of s.discounts) row(d.label, "-" + formatAmount(d.amountPaisa), { soft: true });
  if (!pre) p.line(x, y - 3.2, r, y - 3.2);
  y += 0.8;
  row(label(c, "thisMonth"), formatAmount(s.netPaisa), { bold: true });
  if (s.previousPaisa) row(label(c, "previous"), formatAmount(s.previousPaisa));
  if (s.lateFeePaisa) row(label(c, "lateFee"), formatAmount(s.lateFeePaisa), { soft: true });
  if (!pre) p.rect(x, y - 2.8, iw, 8.6);
  p.text(x + 1.5, y + 2.7, 10, label(c, "total"), { bold: true, color: c.accent });
  p.text(r - 1.5, y + 2.7, 11, formatMoney(s.totalPaisa), { bold: true, align: "end", color: c.accent });
  y += 10;
  const block = (title: string, body: string) => {
    if (!body || pre) return;
    if (title) { p.text(x, y, 7.5, title, { bold: true }); y += 3.5 * k; }
    for (const l of wrap(body, iw, 7.5).slice(0, 6)) { p.text(x, y, 7.5, l, { color: SOFT }); y += 3.3 * k; }
    y += 1.5 * k;
  };
  block("", s.notes); block("", s.lateFeeText); block(label(c, "instructions"), c.instructions); block(label(c, "bank"), c.bankDetails); block("", c.note);
  if (!pre) {
    signature(p, c, s.school, r, h - 17);
    if (c.footerText) p.text(x, h - 7, 7, fit(c.footerText, iw, 7), { color: SOFT });
  }
  return { items: p.items, bottom: y };
}
/* The current design. The one above still prints every challan issued with an older template version, and pre-printed forms. */
const sec = (c: TemplateConfig, k: string) => c.sections[k] ?? DEFAULT_CONFIGS.challan.sections[k] ?? "";
function shrink(s: string, max: number, pt: number, min: number, bold = false) { let q = pt; while (q > min && textWidth(s, q, bold) > max) q -= 0.4; return { text: fit(s, max, q, bold), pt: q }; }
/** One QR code, how to use it, and the WhatsApp number for the receipt. */
function onlinePanel(p: Pen, c: TemplateConfig, pay: PaymentBlock, x: number, y: number, iw: number, k: number): number {
  const q = Math.max(18, (c.pay?.qrMm ?? 26) * Math.max(k, 0.8)) / k, h = q + 5, tx = x + q + 6.5, tw = x + iw - tx - 3, scan = wrap(sec(c, "scan"), tw, 8).slice(0, 3), ask = pay.whatsapp ? wrap(sec(c, "receipt"), tw, 8).slice(0, 2) : [];
  const num = shrink(pay.whatsapp, tw, 11, 7, true), tall = 4.6 + scan.length * 3.5 + (ask.length ? 1.6 + ask.length * 3.5 + 4 : 0); let cy = y + Math.max(2, (h - tall) / 2) + 3;
  p.image(x + 2.5, y + 2.5, q, q, pay.methods[0].qrKey!, "start");
  p.text(tx, cy, 10, fit(sec(c, "online"), tw, 10, true), { bold: true, color: p.accent }); cy += 4.6;
  for (const l of scan) { p.text(tx, cy, 8, l); cy += 3.5; }
  if (ask.length) { cy += 1.6; for (const l of ask) { p.text(tx, cy, 8, l, { color: SOFT }); cy += 3.5; } p.text(tx, cy + 0.9, num.pt, num.text, { bold: true }); }
  for (const [a, b, d, e] of [[x, y, x + iw, y], [x, y + h, x + iw, y + h], [x, y, x, y + h], [x + iw, y, x + iw, y + h]]) p.line(a, b, d, e, { w: 0.25 });
  return y + h;
}
/** The first version of the box, for challans issued with it. */
function payPanel(p: Pen, c: TemplateConfig, pay: PaymentBlock, x: number, y: number, iw: number, k: number): number {
  const top = y, r = x + iw, q = Math.max(18, (c.pay?.qrMm ?? 26) * Math.max(k, 0.8)) / k, qrs = pay.methods.filter((m) => m.qrKey).slice(0, 3), rest = pay.methods.filter((m) => !qrs.includes(m));
  if (pay.methods.length) { p.text(x + 3, y + 5, 8, c.sections.pay ?? "Pay from your phone", { bold: true, color: p.accent }); y += 7.5; }
  if (qrs.length === 1) {
    const m = qrs[0], tx = x + q + 6, tw = r - tx - 3, name = shrink(m.name, tw, 10, 7.5, true), num = shrink(m.number, tw, 10, 6.5, true); let cy = y + Math.max(4, q / 2 - 6);
    p.image(x + 3, y, q, q, m.qrKey!, "start");
    p.text(tx, cy, name.pt, name.text, { bold: true }); cy += 4.6;
    if (m.title) for (const l of wrap(m.title, tw, 7.5).slice(0, 2)) { p.text(tx, cy, 7.5, l, { color: SOFT }); cy += 3.4; }
    if (m.number) p.text(tx, cy + 1.4, num.pt, num.text, { bold: true });
    y += q + 2.5;
  } else if (qrs.length) {
    const cw = (iw - 6) / qrs.length, size = Math.min(q, cw - 4);
    let low = y;
    qrs.forEach((m, i) => {
      const cx = x + 3 + cw * i + cw / 2; let cy = y + size + 3.6;
      p.image(cx - size / 2, y, size, size, m.qrKey!, "middle");
      for (const [t, pt, b] of [[m.name, 8.5, true], [m.title, 7, false], [m.number, 8, true]] as const) if (t) { const f = shrink(t, cw - 2, pt, 6, b); p.text(cx, cy, f.pt, f.text, { align: "middle", bold: b, color: b ? INK : SOFT }); cy += 3.5; }
      low = Math.max(low, cy);
    });
    y = low;
  }
  for (const [i, m] of rest.entries()) {
    if (i || qrs.length) p.line(x + 3, y - 0.6, r - 3, y - 0.6);
    const num = shrink(m.number, iw * 0.55, 8.5, 6.5, true); p.text(x + 3, y + 3.2, 8.5, fit(m.name, iw * 0.4, 8.5, true), { bold: true }); p.text(r - 3, y + 3.2, num.pt, num.text, { bold: true, align: "end" });
    if (m.title) { p.text(x + 3, y + 6.5, 7, fit(m.title, iw - 6, 7), { color: SOFT }); y += 3.3; }
    y += 5.6;
  }
  if (pay.whatsapp) {
    p.rect(x, y, iw, 6.4); const n = shrink(pay.whatsapp, iw * 0.36, 8.5, 6.5, true), t = shrink(c.sections.whatsapp ?? "Paid online? Send a screenshot on WhatsApp", iw - 9 - textWidth(n.text, n.pt, true), 7, 5.2);
    p.text(x + 3, y + 4.1, t.pt, t.text, { color: SOFT }); p.text(r - 3, y + 4.2, n.pt, n.text, { bold: true, align: "end", color: p.accent }); y += 6.4;
  }
  for (const [a, b, d, e] of [[x, top, r, top], [x, y, r, y], [x, top, x, y], [r, top, r, y]]) p.line(a, b, d, e, { w: 0.25 });
  return y;
}
/** Drawn on a larger sheet and reduced by k when there is a lot to say, so type and spacing shrink together. QR codes keep their size. */
function modernCopy(c: TemplateConfig, s: ChallanSnapshot, number: string, copy: string, i: number, x0: number, W: number, H: number, duplicate: boolean, k: number): { items: Item[]; bottom: number } {
  const p = new Pen(c.accent), w = W / k, h = H / k, m = 7 / k, x = m, r = w - m, iw = w - m * 2;
  p.text(x, m + 2, 7.5, copy, { color: SOFT }); if (duplicate) p.text(r, m + 2, 7.5, "Duplicate", { bold: true, align: "end", color: "#8a2f2b" });
  let y = letterhead(p, c, s.school, x, m + 5, iw) + 0.5;
  const month = c.fields.find((f) => f.key === "month" && f.show);
  p.rect(x, y, iw, 8.4); p.text(x + 3, y + 5.8, 11, fit(c.title, iw - (month ? 42 : 6), 11, true), { bold: true, color: c.accent }); if (month) p.text(r - 3, y + 5.7, 9, formatMonth(s.month), { bold: true, align: "end" });
  y += 8.4 + 5.4;
  const v: Record<string, string> = { number, studentName: s.student.name, fatherName: s.student.fatherName, admissionNo: s.student.admissionNo, studentCode: s.student.code, className: s.student.className, section: s.student.section, issueDate: formatDate(s.issueDate), dueDate: formatDate(s.dueDate) };
  const due = c.fields.some((f) => f.key === "dueDate" && f.show), cells = c.fields.filter((f) => f.show && f.key !== "dueDate" && v[f.key]), cols = W > 150 ? 4 : 2, cw = (iw - 4 * (cols - 1)) / cols;
  cells.forEach((f, n) => { const cx = x + (n % cols) * (cw + 4), cy = y + Math.floor(n / cols) * 8.6, val = shrink(v[f.key], cw, 9, 6.8, true); p.text(cx, cy, 6.8, fit(f.label, cw, 6.8), { color: SOFT }); p.text(cx, cy + 3.7, val.pt, val.text, { bold: true }); });
  y += Math.ceil(cells.length / cols) * 8.6 + 1.6;
  p.text(x, y, 7.2, sec(c, "charges"), { color: SOFT }); p.text(r, y, 7.2, sec(c, "amount"), { color: SOFT, align: "end" }); p.line(x, y + 1.7, r, y + 1.7, { w: 0.4, color: c.accent }); y += 6.4;
  const row = (l: string, amt: string, o: { bold?: boolean; soft?: boolean } = {}) => { p.text(x, y, 8.8, fit(l, iw - 28, 8.8, o.bold), { bold: o.bold, color: o.soft ? SOFT : INK }); p.text(r, y, 8.8, amt, { bold: o.bold, align: "end", color: o.soft ? SOFT : INK }); y += 5; };
  for (const l of s.lines) row(l.label, formatAmount(l.amountPaisa));
  for (const d of s.discounts) row(d.label, "-" + formatAmount(d.amountPaisa), { soft: true });
  if (s.previousPaisa) { p.line(x, y - 3.4, r, y - 3.4); y += 0.8; row(sec(c, "thisMonth"), formatAmount(s.netPaisa), { bold: true }); row(sec(c, "previous"), formatAmount(s.previousPaisa)); if (s.lateFeePaisa) row(sec(c, "lateFee"), formatAmount(s.lateFeePaisa), { soft: true }); }
  y -= 2.4;
  p.rect(x, y, iw, 9.6, c.accent); const total = formatMoney(s.totalPaisa);
  p.text(x + 3, y + 6.2, 10, fit(sec(c, "total"), iw - 9 - textWidth(total, 13, true), 10, true), { bold: true, color: "#ffffff" }); p.text(r - 3, y + 6.5, 13, total, { bold: true, align: "end", color: "#ffffff" });
  y += 9.6 + 4.2;
  if (due) p.text(x, y, 8.5, `${sec(c, "payBy")} ${formatDate(s.dueDate)}`, { bold: true }); else y -= 3.4;
  if (c.words !== false) for (const l of wrap(rupeesInWords(s.totalPaisa), iw, 7).slice(0, 2)) { y += 3.4; p.text(x, y, 7, l, { color: SOFT }); }
  y += 4.6;
  const block = (title: string, body: string) => {
    if (!body) return;
    y += 1.2; if (title) { p.text(x, y, 7.5, title, { bold: true }); y += 3.5; }
    for (const l of wrap(body, iw, 7.5).slice(0, 6)) { p.text(x, y, 7.5, l, { color: SOFT }); y += 3.4; }
    y += 1.4;
  };
  block("", s.notes);
  for (const b of c.blocks ?? DEFAULT_CONFIGS.challan.blocks!) {
    if (!b.show) continue;
    if (b.key === "pay") { if (s.payment && (s.payment.methods.length || s.payment.whatsapp) && !(c.pay?.firstCopyOnly && i)) y = (s.payment.online ? onlinePanel : payPanel)(p, c, s.payment, x, y - 1, iw, k) + 4.6; }
    else if (b.key === "instructions") block(sec(c, "instructions"), c.instructions); else if (b.key === "bank") block(sec(c, "bank"), c.bankDetails); else if (b.key === "lateFee") block("", s.lateFeeText); else block("", c.note);
  }
  signature(p, c, s.school, r, h - m - 7);
  if (c.footerText) p.text(x, h - m + 1, 7, fit(c.footerText, iw, 7), { color: SOFT });
  return { bottom: y * k, items: p.items.map((t): Item => t.t === "line" ? { ...t, x1: t.x1 * k + x0, x2: t.x2 * k + x0, y1: t.y1 * k, y2: t.y2 * k, w: t.w * k } : t.t === "text" ? { ...t, x: t.x * k + x0, y: t.y * k, pt: t.pt * k } : { ...t, x: t.x * k + x0, y: t.y * k, w: t.w * k, h: t.h * k }) };
}
export function layoutChallan(c: TemplateConfig, s: ChallanSnapshot, number: string, o: { duplicate?: boolean; copy?: number } = {}): Page[] {
  const copies = o.copy !== undefined ? [c.copies[o.copy] ?? c.copies[0]] : c.copies;
  const pre = c.page.layout === "preprinted" && o.copy === undefined;
  const W = copies.length === 1 ? 210 : 297, H = copies.length === 1 ? 297 : 210;
  const w = pre ? c.page.copyWidthMm : W / copies.length;
  const cfg = pre ? c : { ...c, page: { ...c.page, layout: "a4" as const } };
  const items: Item[] = [];
  copies.forEach((copy, i) => {
    if (c.design === "modern" && !pre) {
      let m = modernCopy(cfg, s, number, copy, o.copy ?? i, i * w, w, H, !!o.duplicate, 1);
      for (const k of [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55]) { if (m.bottom <= H - 20) break; m = modernCopy(cfg, s, number, copy, o.copy ?? i, i * w, w, H, !!o.duplicate, k); }
      items.push(...m.items);
      if (i > 0) items.push({ t: "line", x1: i * w, y1: 0, x2: i * w, y2: H, w: 0.25, color: SOFT, dash: true });
      return;
    }
    let best = challanCopy(cfg, s, number, copy, i * w, w, H, !!o.duplicate, 1);
    for (const k of [0.92, 0.84, 0.76, 0.68]) { if (best.bottom <= H - 30) break; best = challanCopy(cfg, s, number, copy, i * w, w, H, !!o.duplicate, k); }
    items.push(...best.items);
    if (i > 0 && !pre) items.push({ t: "line", x1: i * w, y1: 0, x2: i * w, y2: H, w: 0.25, color: SOFT, dash: true });
  });
  return [{ w: W, h: H, items }];
}

/* ---------- receipt and voucher: half a page of A4, shared shape ---------- */
function slip(c: TemplateConfig, school: SchoolBlock, values: Record<string, string>, body: (p: Pen, y: number, x: number, r: number) => void): Page[] {
  const W = 210, H = 148.5, x = 14, r = W - 14;
  const p = new Pen(c.accent);
  let y = letterhead(p, c, school, x, 11, r - x) + 2;
  p.line(x, y, r, y, { w: 0.5, color: c.accent });
  p.text(x, y + 8, 14, c.title, { bold: true });
  y += 17;
  const shown = c.fields.filter((f) => f.show), half = Math.ceil(shown.length / 2);
  shown.forEach((f, i) => {
    const cx = i < half ? x : x + 94, cy = y + (i % half) * 5.6;
    p.text(cx, cy, 8.5, fit(f.label, 28, 8.5), { color: SOFT });
    p.text(cx + 30, cy, 9, fit(values[f.key] || "-", 58, 9, true), { bold: true });
  });
  body(p, y + half * 5.6 + 3, x, r);
  signature(p, c, school, r, H - 17);
  for (const [i, l] of wrap([c.note, c.footerText].filter(Boolean).join("\n"), 110, 7.5).slice(0, 3).entries()) p.text(x, H - 17 + i * 3.4, 7.5, l, { color: SOFT });
  return [{ w: W, h: H, items: p.items }];
}
export function layoutReceipt(c: TemplateConfig, s: ReceiptSnapshot, number: string): Page[] {
  return slip(c, s.school, { number, date: formatDate(s.date), studentName: s.studentName, fatherName: s.fatherName, admissionNo: s.admissionNo, className: s.className, challanNo: s.challanNo, method: s.method, reference: s.reference, receivedBy: s.receivedBy }, (p, y, x, r) => {
    p.rect(x, y, r - x, 12);
    p.text(x + 3, y + 7.6, 10, label(c, "amount"), { bold: true, color: c.accent }); p.text(r - 3, y + 7.9, 14, formatMoney(s.amountPaisa), { bold: true, align: "end", color: c.accent });
    p.text(x, y + 18, 8.5, label(c, "words"), { color: SOFT }); p.text(x + 30, y + 18, 9, fit(rupeesInWords(s.amountPaisa), 145, 9));
    p.text(x, y + 23.6, 8.5, fit(label(c, "balance"), 60, 8.5), { color: SOFT }); p.text(x + 62, y + 23.6, 9, formatMoney(s.balancePaisa), { bold: true });
  });
}
export function layoutVoucher(c: TemplateConfig, s: VoucherSnapshot, number: string): Page[] {
  return slip(c, s.school, { number, date: formatDate(s.date), staffName: s.staffName, staffCode: s.staffCode, designation: s.designation, month: formatMonth(s.month), method: s.method, reference: s.reference }, (p, y, x, r) => {
    const rows: [string, number, boolean][] = [["basic", s.basicPaisa, false], ["allowances", s.allowancesPaisa, false], ["bonus", s.bonusPaisa, false], ["deductions", -s.deductionsPaisa, false], ["advances", -s.advancesPaisa, false], ["net", s.netPaisa, true], ["paid", s.paidPaisa, true], ["pending", s.pendingPaisa, false]];
    let cy = y + 2;
    for (const [k, v, bold] of rows) {
      if (!v && !["basic", "net", "paid", "pending"].includes(k)) continue;
      if (k === "net") p.line(x, cy - 3.6, r, cy - 3.6);
      if (k === "paid") p.rect(x, cy - 3.8, r - x, 5.4);
      p.text(x + 2, cy, 9, label(c, k), { bold, color: bold ? INK : SOFT }); p.text(r - 2, cy, 9, formatAmount(v), { bold, align: "end" });
      cy += 5.4;
    }
  });
}

/* ---------- lists ---------- */
export function layoutDefaulters(c: TemplateConfig, d: DefaultersData): Page[] {
  const W = 297, H = 210, x = 12, r = W - 12, pages: Page[] = [];
  const weights: Record<string, number> = { admissionNo: 28, name: 44, fatherName: 44, contact: 30, className: 30, months: 60, outstanding: 32 };
  const cols = c.fields.filter((f) => f.show), sum = cols.reduce((s, f) => s + (weights[f.key] ?? 30), 0);
  const widths = cols.map((f) => ((weights[f.key] ?? 30) / sum) * (r - x));
  let i = 0;
  do {
    const p = new Pen(c.accent); let y: number;
    if (i === 0) {
      y = letterhead(p, c, d.school, x, 10, r - x) + 2; p.line(x, y, r, y, { w: 0.5, color: c.accent });
      p.text(x, y + 7, 13, c.title, { bold: true }); p.text(x, y + 12, 8.5, d.subtitle, { color: SOFT });
      p.text(r, y + 7, 9, `${label(c, "count")}: ${d.rows.length}`, { align: "end", color: SOFT }); p.text(r, y + 12, 9.5, `${label(c, "total")}: ${formatMoney(d.totalPaisa)}`, { align: "end", bold: true });
      y += 20;
    } else y = 16;
    p.rect(x, y - 4, r - x, 6);
    let cx = x;
    cols.forEach((f, n) => { const e = f.key === "outstanding"; p.text(e ? cx + widths[n] - 1.5 : cx + 1.5, y, 8, fit(f.label, widths[n] - 3, 8, true), { bold: true, align: e ? "end" : "start" }); cx += widths[n]; });
    y += 6.4;
    while (i < d.rows.length && y < H - 14) {
      const row = d.rows[i++], v: Record<string, string> = { ...row, outstanding: formatAmount(row.outstandingPaisa) } as never; cx = x;
      cols.forEach((f, n) => { const e = f.key === "outstanding"; p.text(e ? cx + widths[n] - 1.5 : cx + 1.5, y, 8.5, fit(v[f.key] || "-", widths[n] - 3, 8.5, e), { bold: e, align: e ? "end" : "start" }); cx += widths[n]; });
      p.line(x, y + 1.9, r, y + 1.9, { w: 0.1 }); y += 5.8;
    }
    p.text(x, H - 7, 7, fit(c.footerText, 200, 7), { color: SOFT }); p.text(r, H - 7, 7, `Page ${pages.length + 1}`, { align: "end", color: SOFT });
    pages.push({ w: W, h: H, items: p.items });
  } while (i < d.rows.length);
  return pages;
}
export function layoutStatement(c: TemplateConfig, d: StatementData): Page[] {
  const W = 210, H = 297, x = 16, r = W - 16, pages: Page[] = [];
  let p = new Pen(c.accent);
  let y = letterhead(p, c, d.school, x, 12, r - x) + 2;
  p.line(x, y, r, y, { w: 0.5, color: c.accent }); p.text(x, y + 9, 15, c.title, { bold: true });
  p.text(r, y + 9, 9.5, `${formatDate(d.from)} to ${formatDate(d.to)}`, { align: "end", color: SOFT }); y += 20;
  const flush = () => { pages.push({ w: W, h: H, items: p.items }); p = new Pen(c.accent); y = 20; };
  const need = (h: number) => { if (y + h > H - 30) flush(); };
  const row = (l: string, v: number, bold = false) => { need(6); p.text(x + 1.5, y, 9.5, fit(l, 120, 9.5, bold), { bold, color: bold ? INK : SOFT }); p.text(r - 1.5, y, 9.5, formatAmount(v), { bold, align: "end" }); p.line(x, y + 2, r, y + 2, { w: 0.1 }); y += 6.2; };
  const head = (t: string) => { need(20); p.text(x, y, 11, t, { bold: true, color: c.accent }); y += 6.6; };
  for (const f of c.fields) {
    if (!f.show) continue;
    if (f.key === "net") { need(14); p.rect(x, y - 5, r - x, 9); p.text(x + 3, y + 0.8, 10.5, f.label, { bold: true, color: c.accent }); p.text(r - 3, y + 0.8, 11.5, formatMoney(d.netPaisa), { bold: true, align: "end", color: c.accent }); y += 13; continue; }
    head(f.label);
    if (f.key === "fees") { row(label(c, "billed"), d.billedPaisa); row(label(c, "received"), d.receivedPaisa, true); row(`${label(c, "partial")} (${d.partialCount})`, d.partialPaisa); row(label(c, "outstanding"), d.outstandingPaisa, true); }
    if (f.key === "salaries") { row(label(c, "paid"), d.salariesPaidPaisa, true); row(label(c, "pending"), d.salariesPendingPaisa); }
    if (f.key === "expenses") { for (const e of d.expenses) row(e.name, e.amountPaisa); row(label(c, "totalExpenses"), d.expensesPaisa, true); }
    if (f.key === "accounts") {
      const cols = [92, 119, 146, 178]; const top = y;
      (["opening", "in", "out", "closing"] as const).forEach((k, i) => p.text(x + cols[i] - 1.5, top, 8.5, label(c, k), { align: "end", color: SOFT })); y += 5.6;
      for (const a of d.accounts) { need(6); p.text(x + 1.5, y, 9.5, fit(a.name, 60, 9.5)); [a.openingPaisa, a.inPaisa, a.outPaisa, a.closingPaisa].forEach((v, i) => p.text(x + cols[i] - 1.5, y, 9.5, formatAmount(v), { align: "end", bold: i === 3 })); p.line(x, y + 2, r, y + 2, { w: 0.1 }); y += 6.2; }
    }
    y += 5;
  }
  signature(p, c, d.school, r, H - 24);
  const foot = [c.note, c.footerText].filter(Boolean).join("  "); if (foot) p.text(x, H - 10, 7.5, fit(foot, r - x, 7.5), { color: SOFT });
  flush();
  return pages;
}
