"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type RowSelectionState, type SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { formatDate, formatMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Avatar, Money, Status } from "./page";

export type Col = { key: string; label: string; type?: "text" | "money" | "date" | "month" | "status" | "person" | "muted" | "node"; sub?: string; photo?: string; sortable?: boolean; hideOnPhone?: boolean };
export type RowData = { id: string; href?: string } & Record<string, unknown>;
/** Rows come from the server as plain data. Columns say how to show each value, so every table aligns the same way. */
export function DataTable({ cols, rows, pageSize = 50, bulk, footer }: { cols: Col[]; rows: RowData[]; pageSize?: number; bulk?: (ids: string[], clear: () => void) => React.ReactNode; footer?: React.ReactNode }) {
  const router = useRouter(), [sorting, setSorting] = useState<SortingState>([]), [sel, setSel] = useState<RowSelectionState>({});
  const columns = useMemo<ColumnDef<RowData>[]>(() => cols.map((c) => ({ id: c.key, accessorFn: (r) => r[c.key] as string | number, header: c.label, enableSorting: c.sortable !== false && c.type !== "node" && !!c.label, sortUndefined: "last" })), [cols]);
  const t = useReactTable({ data: rows, columns, getRowId: (r) => r.id, state: { sorting, rowSelection: sel }, onSortingChange: setSorting, onRowSelectionChange: setSel, enableRowSelection: !!bulk, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize } }, autoResetPageIndex: false });
  const picked = Object.keys(sel).filter((k) => sel[k] && rows.some((r) => r.id === k)), end = (c: Col) => c.type === "money";
  const cell = (c: Col, r: RowData) => {
    const v = r[c.key];
    if (c.type === "node") return v as React.ReactNode;
    if (v === null || v === undefined || v === "") return <span className="text-ink-3">—</span>;
    if (c.type === "month" && r.href && c === cols[0]) return <Link href={r.href} className="hover:text-green hover:underline underline-offset-3">{formatMonth(v as string)}</Link>;
    if (c.type === "money") return <Money paisa={v as number} />; if (c.type === "date") return formatDate(v as string); if (c.type === "month") return formatMonth(v as string); if (c.type === "status") return <Status value={v as string} />;
    const main = r.href && c === cols.find((x) => x.type !== "node") ? <Link href={r.href} className="hover:text-green hover:underline underline-offset-3">{String(v)}</Link> : String(v);
    if (c.type === "person") return <span className="flex items-center gap-3"><Avatar name={String(v)} photoKey={c.photo ? (r[c.photo] as string) : null} size={32} /><span className="leading-tight">{main}{c.sub && r[c.sub] ? <span className="block text-[13px] text-ink-3">{String(r[c.sub])}</span> : null}</span></span>;
    return <span className={c.type === "muted" ? "text-ink-3" : ""}>{main}{c.sub && r[c.sub] ? <span className="block text-[13px] leading-tight text-ink-3">{String(r[c.sub])}</span> : null}</span>;
  };
  const pages = t.getPageCount(), pi = t.getState().pagination.pageIndex;
  return (
    <div>
      <div className="overflow-hidden rounded-lg border bg-sheet">
        <Table>
          <TableHeader><TableRow className="hover:bg-transparent">
            {bulk && <TableHead className="w-10"><Checkbox aria-label="Select all" checked={t.getIsAllRowsSelected() ? true : t.getIsSomeRowsSelected() ? "indeterminate" : false} onCheckedChange={(v) => t.toggleAllRowsSelected(!!v)} /></TableHead>}
            {t.getHeaderGroups()[0].headers.map((h, i) => { const c = cols[i], s = h.column.getIsSorted(); return <TableHead key={h.id} aria-sort={s ? (s === "asc" ? "ascending" : "descending") : undefined} className={cn(end(c) && "text-right", c.hideOnPhone && "hidden md:table-cell")}>{h.column.getCanSort() ? <button onClick={h.column.getToggleSortingHandler()} className={cn("inline-flex items-center gap-1 hover:text-ink", end(c) && "flex-row-reverse", s && "text-ink")}>{flexRender(h.column.columnDef.header, h.getContext())}{s === "asc" ? <ArrowUp className="size-3.5" strokeWidth={1.5} /> : s === "desc" ? <ArrowDown className="size-3.5" strokeWidth={1.5} /> : null}</button> : c.label ? c.label : <span className="sr-only">Actions</span>}</TableHead>; })}
          </TableRow></TableHeader>
          <TableBody>{t.getRowModel().rows.map((row) => (
            <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined} className={cn("h-14 data-[state=selected]:bg-green-wash", row.original.href && "cursor-pointer")} onClick={(e) => { if (row.original.href && !(e.target as HTMLElement).closest("a,button,input,label,[role=dialog]")) router.push(row.original.href); }}>
              {bulk && <TableCell><Checkbox aria-label="Select row" checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} /></TableCell>}
              {cols.map((c) => <TableCell key={c.key} className={cn(end(c) && "text-right", c.type === "node" && "text-right", c.hideOnPhone && "hidden md:table-cell")}>{cell(c, row.original)}</TableCell>)}
            </TableRow>))}</TableBody>
        </Table>
        {footer && <div className="border-t px-3 py-3 text-sm">{footer}</div>}
      </div>
      {picked.length > 0 && bulk && <div className="sticky bottom-4 z-10 mt-3 flex min-h-12 flex-wrap items-center gap-2 rounded-lg bg-ink px-4 py-2 text-sm text-paper shadow-float"><span className="mr-2">{picked.length} selected</span>{bulk(picked, () => setSel({}))}<button className="ml-auto text-sm underline underline-offset-3" onClick={() => setSel({})}>Clear</button></div>}
      {pages > 1 && <div className="mt-3 flex items-center justify-end gap-2 text-sm text-ink-3"><span className="mr-2">Page {pi + 1} of {pages}</span><Button size="icon-sm" variant="outline" aria-label="Previous page" disabled={!t.getCanPreviousPage()} onClick={() => t.previousPage()}><ChevronLeft strokeWidth={1.5} /></Button><Button size="icon-sm" variant="outline" aria-label="Next page" disabled={!t.getCanNextPage()} onClick={() => t.nextPage()}><ChevronRight strokeWidth={1.5} /></Button></div>}
    </div>
  );
}
