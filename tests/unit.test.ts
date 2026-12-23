import { describe, expect, it } from "vitest";
import { formatAmount, parseRupees, percentOf, rupeesInWords } from "@/lib/money";
import { addDays, addMonths, dueDateFor, isDate, monthEnd, todayIn } from "@/lib/dates";
import { patternError, sampleNumber } from "@/lib/numbering";
import { challanStatus, computeCharges, siblingValue, versionFor } from "@/lib/fees";
import { money } from "@/schemas";
import { buildXlsx } from "@/lib/xlsx";
import { unzipSync, strFromU8 } from "fflate";
import { hashPassword, openCnic, sealCnic, verifyPassword } from "@/server/crypto";

describe("money", () => {
  it("parses rupees to integer paisa without floats", () => {
    expect(parseRupees("1,234.5")).toBe(123450); expect(parseRupees("0.29")).toBe(29); expect(parseRupees("19.99")).toBe(1999);
    for (const bad of ["", "-5", "1.234", "abc", "1e5"]) expect(parseRupees(bad)).toBeNull();
  });
  it("formats and spells", () => { expect(formatAmount(-123450)).toBe("-1,234.50"); expect(rupeesInWords(12_345_600_00)).toBe("One crore twenty-three lakh forty-five thousand six hundred rupees only"); });
  it("rounds percentages to whole paisa", () => { expect(percentOf(33333, 1250)).toBe(4167); expect(Number.isInteger(percentOf(1, 3333))).toBe(true); });
  it("schema output can be parsed again unchanged", () => { const once = money.parse("4500"); expect(once).toBe(450000); expect(money.parse(once)).toBe(450000); });
});
describe("dates", () => {
  it("uses the school timezone", () => { expect(todayIn("Asia/Karachi", Date.parse("2026-12-31T20:00:00Z"))).toBe("2027-01-01"); });
  it("does month arithmetic", () => { expect(addMonths("2026-11", 3)).toBe("2027-02"); expect(monthEnd("2028-02")).toBe("2028-02-29"); expect(dueDateFor("2026-02", 31)).toBe("2026-02-28"); expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); expect(isDate("2026-02-30")).toBe(false); });
});
it("validates and previews number patterns", () => { expect(patternError("CH-{YYYY}")).toBeTruthy(); expect(patternError("{NN}-{NN}")).toBeTruthy(); expect(patternError("CH-{FOO}-{NN}")).toBeTruthy(); expect(sampleNumber("CH-{YYYY}-{NNNN}", "2026-12-15", 7)).toBe("CH-2026-0007"); });

const comps = [{ id: "t", name: "Tuition", glLabel: "T", recurring: true, sortOrder: 0 }, { id: "a", name: "Admission", glLabel: "A", recurring: false, sortOrder: 1 }];
const d = (o: object) => ({ id: "d", name: "D", kind: "scholarship", unit: "bps" as const, value: 5000, tiers: null, componentIds: null, active: true, ...o });
describe("fee calculation", () => {
  const items = [{ componentId: "a", amountPaisa: 100000 }, { componentId: "t", amountPaisa: 400000 }];
  it("bills one-time components once and orders lines", () => {
    expect(computeCharges({ items, discounts: [], components: comps, discountTypes: [], childOrder: null, billedOneTime: new Set() }).lines.map((l) => l.label)).toEqual(["Tuition", "Admission"]);
    expect(computeCharges({ items, discounts: [], components: comps, discountTypes: [], childOrder: null, billedOneTime: new Set(["a"]) }).netPaisa).toBe(400000);
  });
  it("applies a percentage to recurring components only, and never goes below zero", () => {
    expect(computeCharges({ items, discounts: [{ discountTypeId: "d", value: null, reason: "" }], components: comps, discountTypes: [d({})], childOrder: null, billedOneTime: new Set() }).discountPaisa).toBe(200000);
    expect(computeCharges({ items, discounts: [{ discountTypeId: "d", value: 99_999_999, reason: "" }], components: comps, discountTypes: [d({ unit: "paisa" })], childOrder: null, billedOneTime: new Set() }).netPaisa).toBe(100000);
  });
  it("picks the sibling tier by child order", () => { const t = [{ childOrder: 2, value: 1000 }, { childOrder: 3, value: 2000 }]; expect([1, 2, 3, 5].map((n) => siblingValue(t, n))).toEqual([0, 1000, 2000, 2000]); });
  it("finds the version in force for a month", () => { const v = [{ effectiveMonth: "2026-04", createdAt: 1, n: 1 }, { effectiveMonth: "2026-10", createdAt: 2, n: 2 }]; expect(versionFor(v, "2026-09")!.n).toBe(1); expect(versionFor(v, "2026-10")!.n).toBe(2); expect(versionFor(v, "2026-03")).toBeNull(); });
});
it("derives status", () => {
  const c = { lifecycle: "ISSUED" as const, netPaisa: 100, dueDate: "2026-12-10" };
  expect([challanStatus(c, 0, "2026-12-10"), challanStatus(c, 50, "2026-12-10"), challanStatus(c, 50, "2026-12-11"), challanStatus(c, 100, "2027-01-01")]).toEqual(["UNPAID", "PARTIAL", "OVERDUE", "PAID"]);
});
it("seals CNICs per school and hashes passwords", async () => {
  const a = await sealCnic("k", "t1", "3520212345671"); expect(JSON.stringify(a)).not.toContain("3520212345671"); expect(await openCnic("k", "t1", a.cnicEnc)).toBe("35202-1234567-1"); await expect(openCnic("k", "t2", a.cnicEnc)).rejects.toThrow();
  const h = await hashPassword("correct horse"); expect(await verifyPassword({ hash: h, password: "correct horse" })).toBe(true); expect(await verifyPassword({ hash: h, password: "wrong" })).toBe(false);
});
it("writes a readable xlsx with exact amounts", () => { const z = unzipSync(buildXlsx([{ name: "A & B", header: ["Name", "Due"], rows: [["=HYPERLINK(1)", { paisa: 1999 }]] }])); const x = strFromU8(z["xl/worksheets/sheet1.xml"]); expect(x).toContain("<v>19.99</v>"); expect(x).toContain('t="inlineStr"'); });
