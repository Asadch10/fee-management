"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type Col, type RowData } from "./data-table";
export function SlipTable({ cols, rows }: { cols: Col[]; rows: RowData[] }) {
  return <DataTable cols={cols} rows={rows} pageSize={100} bulk={(ids) => ids.length > 60 ? <span>Print up to 60 at a time</span> : <Button asChild size="sm" variant="secondary"><a href={`/print/slips?ids=${ids.join(",")}`} target="_blank" rel="noreferrer"><Printer strokeWidth={1.5} />Print {ids.length}</a></Button>} />;
}
