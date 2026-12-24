/* Copies one school from the live site into the local database, to review changes with real records. It only reads from live.
 *   npm run pull-school -- owner@example.com            add it (needs a Cloudflare login that can read the live database)
 *   npm run pull-school -- owner@example.com --replace  throw away the local copy of that school and take it again
 * Full CNIC numbers are left out, because the live key is not used here. The last four digits stay. */
import { execFileSync } from "node:child_process"; import { guards } from "./guards.mjs"; import { mkdirSync, rmSync, writeFileSync } from "node:fs";
const [email, flag] = process.argv.slice(2), profile = process.env.WRANGLER_PROFILE ?? "schoolflow", out = "scripts/.out/pull"; if (!/^[^\s'"]+@[^\s'"]+$/.test(email ?? "")) throw new Error("Give the owner's email");
const wr = (a, o = {}) => execFileSync("npx", ["wrangler", ...a], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1" }, ...o });
const sql = (where, q) => JSON.parse(wr(["d1", "execute", "maktab", ...(where === "live" ? ["--remote", "--profile", profile] : ["--local"]), "--json", "--command", q])).map((r) => r.results);
const lit = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const [schools] = sql("live", `select t.id, t.name from tenants t join memberships m on m.tenant_id = t.id join user u on u.id = m.user_id where u.email = ${lit(email)}`); if (schools.length !== 1) throw new Error(`Found ${schools.length} schools for that email`);
const id = schools[0].id, [names, cols, have] = sql("local", "select name from sqlite_master where type = 'table' and name not like 'sqlite%' and name not like '\\_%' escape '\\'; select m.name t, c.name c from sqlite_master m join pragma_table_info(m.name) c where m.type = 'table' and c.name = 'tenant_id'; select id from tenants where id = " + lit(id));
if (have.length && flag !== "--replace") throw new Error("This school is already in the local database. Add --replace to take it again and lose the local changes to it.");
const own = names.map((n) => n.name).filter((n) => cols.some((c) => c.t === n)), who = `(select user_id from memberships where tenant_id = ${lit(id)})`;
const plan = [["tenants", `id = ${lit(id)}`], ["user", `id in ${who}`], ["account", `user_id in ${who}`], ...own.map((t) => [t, `tenant_id = ${lit(id)}`])];
const rows = sql("live", plan.map(([t, w]) => `select * from "${t}" where ${w}`).join("; ")), body = []; let hidden = 0;
if (have.length) for (const [t, w] of [...plan].reverse()) if (t !== "memberships") body.push(`delete from "${t}" where ${w};`);
if (have.length) body.push(`delete from memberships where tenant_id = ${lit(id)};`);
plan.forEach(([t], i) => { for (const r of rows[i]) { if (r.cnic_enc) { r.cnic_enc = r.cnic_hash = null; hidden++; } const k = Object.keys(r); body.push(`insert into "${t}" (${k.map((x) => `"${x}"`).join(", ")}) values (${k.map((x) => lit(r[x])).join(", ")});`); } });
// Finished records are guarded by triggers, so they are lifted for the copy and put back at the end, as the demo data does.
const { names: names2, sql: locks } = guards();
mkdirSync(out, { recursive: true });
try {
  const files = rows[plan.findIndex(([t]) => t === "files")], kv = files.map((f) => ({ key: f.key, value: wr(["kv", "key", "get", f.key, "--binding", "FILES_KV", "--remote", "--profile", profile]).toString("base64"), base64: true, metadata: { mime: f.mime } }));
  writeFileSync(`${out}/school.sql`, [...names2.map((x) => `drop trigger if exists ${x};`), ...body, ...locks].join("\n")); writeFileSync(`${out}/kv.json`, JSON.stringify(kv));
  wr(["d1", "execute", "maktab", "--local", "--file", `${out}/school.sql`, "-y"]); if (kv.length) wr(["kv", "bulk", "put", `${out}/kv.json`, "--binding", "FILES_KV", "--local"]);
  const [[g], ...counts] = sql("local", `select count(*) n from sqlite_master where type = 'trigger'; ${plan.map(([t, w]) => `select count(*) n from "${t}" where ${w}`).join("; ")}`), back = counts.map(([c], i) => ({ t: plan[i][0], n: c.n })), bad = back.filter((b, i) => b.n !== rows[i].length);
  if (g.n !== locks.length || bad.length) throw new Error(`The copy does not match: ${g.n} of ${locks.length} guards, ${bad.map((b) => b.t).join(", ")}`);
  console.log(`${schools[0].name}: ${rows.flat().length} records and ${kv.length} files copied, all counts match. ${hidden} full CNIC numbers left out.`); console.log(back.filter((b) => b.n).map((b) => `${b.t} ${b.n}`).join(", "));
} finally { rmSync(out, { recursive: true, force: true }); }
