/* One layout engine for screen, print and PDF. Every document becomes pages of primitives in millimetres,
 * so the preview, the printout and the PDF cannot drift apart, and a reprint is a pure function of its snapshot. */
import { formatAmount, formatMoney, rupeesInWords } from "../money";
import { formatDate, formatMonth } from "../dates";
import { DEFAULT_CONFIGS, type TemplateConfig } from "./config";
import type { ChallanSnapshot, DefaultersData, ReceiptSnapshot, SchoolBlock, SlipData, StatementData, VoucherSnapshot } from "./data";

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
/* The current design. The one above still prints pre-printed forms and void challans from before the redesign. */
const sec = (c: TemplateConfig, k: string) => c.sections[k] ?? DEFAULT_CONFIGS.challan.sections[k] ?? "";
/** The only three type sizes on a challan: the school and the total, everything people read, and labels. */
const BIG = 10, TEXT = 7.5, SMALL = 6.5;
/** One row height, one inner margin and one gap between sections, in millimetres. */
const ROW = 5.4, IN = 2.2, GAP = 3.4, LINE = 3.5;
/** Baseline that centres one line of type in a row. */
const mid = (y: number, h: number, pt: number) => y + h / 2 + pt * PT * 0.36;
/** The logo with the school's name and address, centred on it. */
function schoolHeader(p: Pen, c: TemplateConfig, s: SchoolBlock, x: number, y: number, w: number): number {
  const logo = c.logo.show && !!s.logoKey, pos = c.logo.position, size = c.logo.sizeMm, centre = pos === "center", tw = logo && !centre ? w - size - 3 : w;
  const names = wrap(c.schoolName || s.name, tw, BIG, true).slice(0, 2), rest = [...wrap(c.schoolAddress || s.address, tw, TEXT).slice(0, 2), ...(c.headerText ? wrap(c.headerText, tw, TEXT).slice(0, 2) : [])].filter(Boolean);
  const tall = names.length * 4.4 + rest.length * LINE; let cy = y;
  if (logo) p.image(centre ? x + (w - size) / 2 : pos === "right" ? x + w - size : x, y, size, size, s.logoKey!, centre ? "middle" : pos === "right" ? "end" : "start");
  if (logo) cy = centre ? y + size + 1.2 : y + Math.max(0, (size - tall) / 2);
  const tx = centre ? x + w / 2 : logo && pos === "left" ? x + size + 3 : x, align = centre ? "middle" as const : "start" as const;
  for (const l of names) { p.text(tx, cy + 3.1, BIG, l, { bold: true, align, color: p.accent }); cy += 4.4; }
  for (const l of rest) { p.text(tx, cy + 2.6, TEXT, l, { align, color: SOFT }); cy += LINE; }
  return Math.max(cy, logo && !centre ? y + size : 0);
}
/** Drawn on a larger sheet and reduced by k when there is a lot to say, so type and spacing shrink together. */
function modernCopy(c: TemplateConfig, s: ChallanSnapshot, number: string, copy: string, i: number, x0: number, W: number, H: number, duplicate: boolean, k: number): { items: Item[]; bottom: number } {
  const p = new Pen(c.accent), w = W / k, h = H / k, m = 7 / k, x = m, r = w - m, iw = w - m * 2;
  const box = (top: number, bottom: number) => { for (const [a, b, d, e] of [[x, top, r, top], [x, bottom, r, bottom], [x, top, x, bottom], [r, top, r, bottom]]) p.line(a, b, d, e); };
  const head = (y: number, left: string, right = "") => { p.rect(x, y, iw, ROW); p.text(x + IN, mid(y, ROW, TEXT), TEXT, fit(left, iw - IN * 2 - textWidth(right, TEXT, true) - 2, TEXT, true), { bold: true, color: c.accent }); p.text(r - IN, mid(y, ROW, TEXT), TEXT, right, { bold: true, align: "end", color: c.accent }); return y + ROW; };

  let y = schoolHeader(p, c, s.school, x, m, iw) + 2.6;

  // Title and student details: names take a full row, the rest sit two to a row.
  const v: Record<string, string> = { number, month: formatMonth(s.month), studentName: s.student.name, fatherName: s.student.fatherName, admissionNo: s.student.admissionNo, studentCode: s.student.code, className: s.student.className, section: s.student.section, issueDate: formatDate(s.issueDate), dueDate: formatDate(s.dueDate) };
  let top = y; y = head(y, c.title, copy); if (duplicate) p.text(x + iw / 2, mid(top, ROW, TEXT), TEXT, "Duplicate", { bold: true, align: "middle", color: "#8a2f2b" });
  const lab = 17.5, half = iw / 2; let left = true;
  const cell = (cx: number, cw: number, l: string, t: string) => { p.text(cx + IN, mid(y, ROW, TEXT), SMALL, fit(l, lab - 1, SMALL), { color: SOFT }); p.text(cx + IN + lab, mid(y, ROW, TEXT), TEXT, fit(t, cw - lab - IN * 2 + 1, TEXT, true), { bold: true }); };
  const shown = c.fields.filter((f) => f.show);
  shown.forEach((f, n) => {
    const wide = (key?: string) => key === "studentName" || key === "fatherName", full = wide(f.key) || (left && (n === shown.length - 1 || wide(shown[n + 1]?.key)));
    if (left && y > top + ROW) p.line(x, y, r, y);
    cell(left ? x : x + half, full ? iw : half, f.label, v[f.key] || "-");
    if (!full && left) { p.line(x + half, y, x + half, y + ROW); left = false; } else { left = true; y += ROW; }
  });
  box(top, y); y += GAP;

  // Charges and the total.
  top = y; y = head(y, sec(c, "charges"), sec(c, "amount"));
  const row = (l: string, amt: string, o: { bold?: boolean; soft?: boolean } = {}) => { const b = mid(y, ROW, TEXT), a = { bold: o.bold, color: o.soft ? SOFT : INK }; if (y > top + ROW) p.line(x, y, r, y); p.text(x + IN, b, TEXT, fit(l, iw - 28, TEXT, o.bold), a); p.text(r - IN, b, TEXT, amt, { ...a, align: "end" }); y += ROW; };
  for (const l of s.lines) row(l.label, formatAmount(l.amountPaisa));
  for (const d of s.discounts) row(d.label, "-" + formatAmount(d.amountPaisa), { soft: true });
  if (s.previousPaisa) { row(sec(c, "thisMonth"), formatAmount(s.netPaisa), { bold: true }); row(sec(c, "previous"), formatAmount(s.previousPaisa)); if (s.lateFeePaisa) row(sec(c, "lateFee"), formatAmount(s.lateFeePaisa), { soft: true }); }
  const total = formatMoney(s.totalPaisa); p.rect(x, y, iw, 7.4, c.accent);
  p.text(x + IN, mid(y, 7.4, TEXT), TEXT, fit(sec(c, "total"), iw - IN * 3 - textWidth(total, BIG, true), TEXT, true), { bold: true, color: "#ffffff" }); p.text(r - IN, mid(y, 7.4, BIG), BIG, total, { bold: true, align: "end", color: "#ffffff" }); y += 7.4;
  if (c.words !== false) { const ls = wrap(rupeesInWords(s.totalPaisa), iw - IN * 2, SMALL).slice(0, 2), t = ROW + (ls.length - 1) * 3; ls.forEach((l, n) => p.text(x + IN, mid(y, ROW, SMALL) + n * 3, SMALL, l, { color: SOFT })); y += t; }
  box(top, y); y += GAP;

  // How to pay, bank details and notes share one kind of box, in the order the school chose.
  const blocks = (c.blocks ?? DEFAULT_CONFIGS.challan.blocks!).filter((b) => b.show).map((b) => b.key), qr = blocks.includes("pay") && !(c.pay?.firstCopyOnly && i) ? s.payment?.methods.find((q) => q.qrKey)?.qrKey : undefined, done = new Set<string>();
  const say = (body: string, x1: number, max: number, color = INK) => { for (const l of wrap(body, max, TEXT).slice(0, 6)) { p.text(x1, y + 2.6, TEXT, l, { color }); y += LINE; } };
  const howToPay = () => {
    const office = blocks.includes("instructions") ? c.instructions.split("\n").map((l) => l.trim()).filter(Boolean) : [], wa = qr ? s.payment!.whatsapp : "", online = qr ? [sec(c, "payOnline"), wa && sec(c, "sendReceipt")].filter(Boolean).join(". ") : "";
    const points = [...office, ...(online ? [online] : [])]; if (!points.length) return;
    const q = qr ? Math.max(20, (c.pay?.qrMm ?? 26) * Math.max(k, 0.8)) / k : 0, start = y, numbered = points.length > 1, tx = x + IN + (numbered ? 4 : 0), max = r - IN - tx - (q ? q + 3 : 0);
    y = head(y, sec(c, "instructions")) + 2; const inner = y;
    points.forEach((t, n) => { if (numbered) p.text(x + IN, y + 2.6, TEXT, `${n + 1}.`, { bold: true, color: c.accent }); say(t, tx, max); if (wa && n === points.length - 1) { p.text(tx, y + 2.6, TEXT, fit(wa, max, TEXT, true), { bold: true }); y += LINE; } y += 1.4; });
    if (qr) { p.image(r - IN - q, inner, q, q, qr, "end"); y = Math.max(y, inner + q + 0.6); }
    y += 0.6; box(start, y); y += GAP;
  };
  const panel = (title: string, body: string[]) => { if (!body.length) return; const start = y; y = head(y, title) + 1.6; for (const b of body) say(b, x + IN, iw - IN * 2, SOFT); y += 1.6; box(start, y); y += GAP; };
  const notes = () => panel(sec(c, "notes"), [s.notes, blocks.includes("lateFee") ? s.lateFeeText : "", blocks.includes("note") ? c.note : ""].filter(Boolean));
  for (const b of blocks) { const kind = b === "pay" || b === "instructions" ? "how" : b === "bank" ? "bank" : "notes"; if (done.has(kind)) continue; done.add(kind); if (kind === "how") howToPay(); else if (kind === "bank") panel(sec(c, "bank"), c.bankDetails ? [c.bankDetails] : []); else notes(); }
  if (!done.has("notes")) notes();

  const foot = h - m;
  if (c.signature.show) { if (c.signature.image && s.school.signatureKey) p.image(r - 34, foot - 14, 34, 10, s.school.signatureKey, "end"); p.line(r - 34, foot - 3.4, r, foot - 3.4, { color: SOFT }); p.text(r, foot, SMALL, c.signature.text, { align: "end", color: SOFT }); }
  if (c.footerText) p.text(x, foot, SMALL, fit(c.footerText, c.signature.show ? iw - 38 : iw, SMALL), { color: SOFT });
  return { bottom: y * k, items: place(p.items, k, x0, 0) };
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


/* ---------- salary slip: two halves of an A4 page, one for the staff member and one to sign and file ---------- */
/** Moves and scales items drawn at the origin, so type and spacing shrink together. */
const place = (items: Item[], k: number, x0: number, y0: number): Item[] => items.map((t): Item => t.t === "line" ? { ...t, x1: t.x1 * k + x0, x2: t.x2 * k + x0, y1: t.y1 * k + y0, y2: t.y2 * k + y0, w: t.w * k } : t.t === "text" ? { ...t, x: t.x * k + x0, y: t.y * k + y0, pt: t.pt * k } : { ...t, x: t.x * k + x0, y: t.y * k + y0, w: t.w * k, h: t.h * k });
const slipLabel = (c: TemplateConfig, k: string) => c.sections[k] ?? DEFAULT_CONFIGS.voucher.sections[k];
function slipCopy(c: TemplateConfig, d: SlipData, copy: string, k: number): { items: Item[]; bottom: number; room: number } {
  const p = new Pen(c.accent), w = 210 / k, h = 148.5 / k, m = 10 / k, x = m, r = w - m, iw = r - x, half = iw / 2, cx = x + half;
  const box = (top: number, bottom: number) => { for (const [a, b, e, f] of [[x, top, r, top], [x, bottom, r, bottom], [x, top, x, bottom], [r, top, r, bottom]]) p.line(a, b, e, f); };
  const head = (y: number, left: string, right = "") => { p.rect(x, y, iw, ROW); p.text(x + IN, mid(y, ROW, TEXT), TEXT, left, { bold: true, color: c.accent }); p.text(r - IN, mid(y, ROW, TEXT), TEXT, right, { bold: true, align: "end", color: c.accent }); return y + ROW; };
  let y = schoolHeader(p, c, d.school, x, m, iw) + 2.6, top = y;
  const paid = d.payments.reduce((a, q) => a + q.amountPaisa, 0), pending = d.netPaisa - paid;

  y = head(y, `Salary slip, ${formatMonth(d.month)}`, copy);
  const facts: [string, string][] = [["Name", d.staffName], ["Slip number", d.number], ["Staff ID", d.staffCode], ["Designation", d.designation], ["Joined", formatDate(d.joiningDate)], ["Status", !d.netPaisa || pending <= 0 ? "Paid" : paid ? "Part paid" : "Not paid yet"]];
  facts.forEach(([l, v], n) => { const at = n % 2 ? cx : x; if (!(n % 2) && n) p.line(x, y, r, y); p.text(at + IN, mid(y, ROW, TEXT), SMALL, l, { color: SOFT }); p.text(at + IN + 20, mid(y, ROW, TEXT), TEXT, fit(v || "-", half - 20 - IN * 2, TEXT, true), { bold: true }); if (n % 2) y += ROW; });
  p.line(cx, top + ROW, cx, y); box(top, y); y += GAP;

  // Earnings and deductions side by side, padded to the same number of rows.
  top = y; p.rect(x, y, iw, ROW);
  const cell = (at: number, l: string, v: string, o: { bold?: boolean; color?: string } = {}) => { p.text(at + IN, mid(y, ROW, TEXT), TEXT, fit(l, half - 28, TEXT, o.bold), o); p.text(at + half - IN, mid(y, ROW, TEXT), TEXT, v, { ...o, align: "end" }); };
  const strong = { bold: true, color: c.accent }; cell(x, "Earnings", "Rs", strong); cell(cx, "Deductions", "Rs", strong); y += ROW;
  for (let n = 0; n < Math.max(d.earnings.length, d.deductions.length, 1); n++) { const a = d.earnings[n], b = d.deductions[n]; if (n) p.line(x, y, r, y); if (a) cell(x, a.label, formatAmount(a.amountPaisa)); if (b) cell(cx, b.label, formatAmount(b.amountPaisa)); else if (!n) cell(cx, "None", "0", { color: SOFT }); y += ROW; }
  const sum = (l: { amountPaisa: number }[]) => formatAmount(l.reduce((a, q) => a + q.amountPaisa, 0));
  p.line(x, y, r, y); cell(x, "Total earnings", sum(d.earnings), { bold: true }); cell(cx, "Total deductions", sum(d.deductions), { bold: true }); y += ROW; p.line(cx, top, cx, y);
  p.rect(x, y, iw, 7.4, c.accent); p.text(x + IN, mid(y, 7.4, TEXT), TEXT, slipLabel(c, "net"), { bold: true, color: "#ffffff" }); p.text(r - IN, mid(y, 7.4, BIG), BIG, formatMoney(d.netPaisa), { bold: true, align: "end", color: "#ffffff" }); y += 7.4;
  p.text(x + IN, mid(y, ROW, SMALL), SMALL, fit(rupeesInWords(d.netPaisa), iw - IN * 2, SMALL), { color: SOFT }); y += ROW; box(top, y); y += GAP;

  if (d.payments.length) {
    top = y; y = head(y, "Payment", pending > 0 ? `Still to pay ${formatMoney(pending)}` : "Paid in full");
    d.payments.slice(0, 4).forEach((q, n) => { if (n) p.line(x, y, r, y); p.text(x + IN, mid(y, ROW, TEXT), TEXT, fit([formatDate(q.date), q.method, q.reference, `Voucher ${q.voucherNo}`].filter(Boolean).join(", "), iw - 34, TEXT)); p.text(r - IN, mid(y, ROW, TEXT), TEXT, formatAmount(q.amountPaisa), { align: "end" }); y += ROW; });
    box(top, y); y += GAP;
  }
  if (d.note) for (const l of wrap(`Note: ${d.note}`, iw, TEXT).slice(0, 2)) { p.text(x, y + 1.6, TEXT, l, { color: SOFT }); y += LINE; }

  const foot = h - m, sign = (a: number, l: string) => { p.line(a, foot - 3.4, a + 40, foot - 3.4, { color: SOFT }); p.text(a, foot, SMALL, l, { color: SOFT }); };
  if (c.signature.show) { sign(x, "Accounts office"); sign(r - 40, c.signature.text); }
  if (c.footerText) p.text(x + iw / 2, foot, SMALL, fit(c.footerText, iw - 90, SMALL), { align: "middle", color: SOFT });
  return { items: p.items, bottom: y * k, room: 148.5 - 10 - 13 * k };
}
export function layoutSlip(c: TemplateConfig, d: SlipData): Page[] {
  const W = 210, H = 297, items: Item[] = [];
  ["Staff copy", "School copy"].forEach((copy, i) => { let k = 1.15, s = slipCopy(c, d, copy, k); while (s.bottom > s.room && k > 0.6) s = slipCopy(c, d, copy, (k -= 0.05)); items.push(...place(s.items, k, 0, i * (H / 2))); });
  items.push({ t: "line", x1: 0, y1: H / 2, x2: W, y2: H / 2, w: 0.25, color: SOFT, dash: true });
  return [{ w: W, h: H, items }];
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
