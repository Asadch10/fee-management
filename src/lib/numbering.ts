/* Pattern tokens: {YYYY} {YY} {MM} and exactly one {N…}, where the count of N is the padding. */
export function patternError(p: string): string | null {
  if ((p.match(/\{N+\}/g) ?? []).length !== 1) return "Use exactly one {NNNN} for the running number";
  if (/[{}]/.test(p.replace(/\{(YYYY|YY|MM|N+)\}/g, ""))) return "Only {YYYY}, {YY}, {MM} and {NNNN} are supported";
  if (p.length > 40) return "Keep the pattern under 40 characters";
  return null;
}
export function resolvePattern(pattern: string, date: string) {
  const s = pattern.replaceAll("{YYYY}", date.slice(0, 4)).replaceAll("{YY}", date.slice(2, 4)).replaceAll("{MM}", date.slice(5, 7));
  const m = /^(.*?)\{(N+)\}(.*)$/.exec(s);
  if (!m) throw new Error("Invalid number pattern");
  return { prefix: m[1], pad: m[2].length, suffix: m[3], key: `${m[1]}#${m[3]}` };
}
export const sampleNumber = (pattern: string, date: string, n = 1) => {
  if (patternError(pattern)) return "";
  const r = resolvePattern(pattern, date);
  return r.prefix + String(n).padStart(r.pad, "0") + r.suffix;
};
