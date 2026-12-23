import { and, eq, sql, type SQL } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { BatchItem } from "drizzle-orm/batch";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { counters } from "./schema";
import { resolvePattern } from "@/lib/numbering";
import { AppError, newId } from "@/lib/utils";

export type Orm = DrizzleD1Database<Record<string, never>>;
export type Stmt = BatchItem<"sqlite">;
type TenantTable = SQLiteTable & { id: SQLiteColumn; tenantId: SQLiteColumn };
type Fields = Record<string, SQLiteColumn | SQL | SQL.Aliased>;
type Row<T extends SQLiteTable> = T["$inferSelect"];
/** `$inferInsert` without tenantId, with SQL allowed for values computed inside the batch. */
type Values<T extends SQLiteTable> = { [K in keyof Omit<T["$inferInsert"], "tenantId">]: T["$inferInsert"][K] | SQL };
type ResultOf<F extends Fields> = { [K in keyof F]: F[K] extends SQLiteColumn<infer C> ? (C["notNull"] extends true ? C["data"] : C["data"] | null) : F[K] extends SQL<infer V> ? V : F[K] extends SQL.Aliased<infer V> ? V : never };

/** The one door to school data. Every read and write is built here, and the tenant filter is added here,
 *  including on each joined table. It is impossible to construct without a tenant id. */
export class TenantDb {
  constructor(private readonly orm: Orm, readonly tenantId: string) {
    if (!tenantId) throw new Error("TenantDb needs a tenant id");
  }
  private own(t: TenantTable, ...c: (SQL | undefined)[]) { return and(eq(t.tenantId, this.tenantId), ...c)!; }

  async list<T extends TenantTable>(t: T, o: { where?: SQL; orderBy?: SQL | SQLiteColumn | (SQL | SQLiteColumn)[]; limit?: number; offset?: number } = {}): Promise<Row<T>[]> {
    let q = this.orm.select().from(t as SQLiteTable).where(this.own(t, o.where)).$dynamic();
    if (o.orderBy) q = q.orderBy(...(Array.isArray(o.orderBy) ? o.orderBy : [o.orderBy]));
    if (o.limit) q = q.limit(o.limit);
    if (o.offset) q = q.offset(o.offset);
    return (await q) as Row<T>[];
  }
  async find<T extends TenantTable>(t: T, where: SQL | undefined): Promise<Row<T> | null> { return (await this.list(t, { where, limit: 1 }))[0] ?? null; }
  async get<T extends TenantTable>(t: T, id: string, what = "Record"): Promise<Row<T>> {
    const r = await this.find(t, eq(t.id, id));
    if (!r) throw new AppError(`${what} not found`, 404);
    return r;
  }
  /** Joins and aggregates. */
  async select<F extends Fields>(fields: F, t: TenantTable, o: { join?: [TenantTable, SQL][]; where?: SQL; groupBy?: (SQLiteColumn | SQL)[]; having?: SQL; orderBy?: (SQL | SQLiteColumn)[]; limit?: number; offset?: number } = {}): Promise<ResultOf<F>[]> {
    let q = this.orm.select(fields as never).from(t as SQLiteTable).$dynamic();
    for (const [jt, on] of o.join ?? []) q = q.leftJoin(jt, this.own(jt, on)) as never;
    q = q.where(this.own(t, o.where));
    if (o.groupBy) q = q.groupBy(...o.groupBy);
    if (o.having) q = q.having(o.having);
    if (o.orderBy) q = q.orderBy(...o.orderBy);
    if (o.limit) q = q.limit(o.limit);
    if (o.offset) q = q.offset(o.offset);
    return (await q) as never;
  }
  async sum(t: TenantTable, col: SQLiteColumn, where?: SQL): Promise<number> {
    return (await this.select({ v: sql<number>`coalesce(sum(${col}), 0)` }, t, { where }))[0].v;
  }
  async count(t: TenantTable, where?: SQL): Promise<number> {
    return (await this.select({ v: sql<number>`count(*)` }, t, { where }))[0].v;
  }
  insert<T extends TenantTable>(t: T, v: Values<T>): Stmt {
    return this.orm.insert(t).values({ ...v, tenantId: this.tenantId } as never) as unknown as Stmt;
  }
  update<T extends TenantTable>(t: T, set: Partial<Values<T>>, where: SQL): Stmt {
    const { tenantId: _t, id: _i, ...safe } = set as Record<string, unknown>;
    return this.orm.update(t).set(safe as never).where(this.own(t, where)) as unknown as Stmt;
  }
  /** All or nothing. D1 has no interactive transactions, so each financial operation is exactly one of these. */
  async batch(stmts: Stmt[]): Promise<void> {
    if (stmts.length) await this.orm.batch(stmts as [Stmt, ...Stmt[]]);
  }
  /** Takes the next number inside the same batch as the row that uses it, so two requests cannot get the same one
   *  and a failed batch does not burn one. Put `take` before the insert that uses `value`. */
  number(kind: string, pattern: string, date: string): { take: Stmt; value: SQL<string> } {
    const r = resolvePattern(pattern, date), key = `${kind}:${r.key}`;
    const take = this.orm.insert(counters).values({ id: newId(), tenantId: this.tenantId, key, value: 1 })
      .onConflictDoUpdate({ target: [counters.tenantId, counters.key], set: { value: sql`${counters.value} + 1` } }) as unknown as Stmt;
    // Column names are written out because SQLite resolves them inside the scalar subquery.
    const value = sql<string>`(select ${r.prefix} || printf(${`%0${r.pad}d`}, value) || ${r.suffix} from counters where tenant_id = ${this.tenantId} and key = ${key})`;
    return { take, value };
  }
}
/** D1 allows 100 bound values per statement. A JSON list binds as one. */
export const inList = (col: SQLiteColumn, ids: string[]): SQL => sql`${col} in (select value from json_each(${JSON.stringify(ids)}))`;
