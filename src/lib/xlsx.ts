import { strToU8, zipSync } from "fflate";
/* A small XLSX writer. ExcelJS works in Workers but costs about 250 KB of a 3 MB bundle limit for features we do not use. */
export type Cell = string | number | { paisa: number } | null;
export type Sheet = { name: string; widths?: number[]; header: string[]; rows: Cell[][]; totals?: Cell[] };
const esc = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (n: number): string => (n >= 26 ? col(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
const rupees = (p: number) => `${p < 0 ? "-" : ""}${Math.floor(Math.abs(p) / 100)}.${String(Math.abs(p) % 100).padStart(2, "0")}`;
function row(cells: Cell[], r: number, bold: boolean) {
  return `<row r="${r}">` + cells.map((c, i) => {
    if (c === null) return "";
    const ref = `${col(i)}${r}`;
    if (typeof c === "string") return `<c r="${ref}" t="inlineStr" s="${bold ? 1 : 0}"><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
    if (typeof c === "number") return `<c r="${ref}" s="${bold ? 1 : 0}"><v>${c}</v></c>`;
    return `<c r="${ref}" s="${bold ? 3 : 2}"><v>${rupees(c.paisa)}</v></c>`;
  }).join("") + "</row>";
}
export function buildXlsx(sheets: Sheet[]): Uint8Array {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org";
  const out: Record<string, Uint8Array> = {};
  sheets.forEach((s, i) => {
    const rows = [row(s.header, 1, true), ...s.rows.map((r, n) => row(r, n + 2, false)), ...(s.totals ? [row(s.totals, s.rows.length + 2, true)] : [])];
    const cols = s.header.map((_, n) => `<col min="${n + 1}" max="${n + 1}" width="${s.widths?.[n] ?? 18}" customWidth="1"/>`).join("");
    out[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`${X}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows.join("")}</sheetData></worksheet>`);
  });
  out["xl/workbook.xml"] = strToU8(`${X}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  out["xl/_rels/workbook.xml.rels"] = strToU8(`${X}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rIdS" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  out["xl/styles.xml"] = strToU8(`${X}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf fontId="0"/><xf fontId="1" applyFont="1"/><xf numFmtId="4" fontId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`);
  out["_rels/.rels"] = strToU8(`${X}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  out["[Content_Types].xml"] = strToU8(`${X}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  return zipSync(out, { level: 6 });
}
