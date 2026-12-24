import { readFileSync, readdirSync } from "node:fs";
/** The database guards as they stand after every migration, so a later version of a trigger replaces the earlier one. */
export function guards() {
  const all = new Map();
  for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) for (const part of readFileSync(`migrations/${f}`, "utf8").split("--> statement-breakpoint")) {
    const q = part.split("\n").filter((l) => !l.startsWith("--")).join("\n").trim(), drop = /^drop trigger\s+(?:if exists\s+)?["`]?(\w+)/i.exec(q), make = /^create trigger\s+(?:if not exists\s+)?["`]?(\w+)/i.exec(q);
    if (drop) all.delete(drop[1]); else if (make) all.set(make[1], q.endsWith(";") ? q : `${q};`);
  }
  return { names: [...all.keys()], sql: [...all.values()] };
}
