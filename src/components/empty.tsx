"use client";
import { Drawer } from "@lucasmarkes/hairline/react";
import { EmptyState } from "@astryxdesign/core/EmptyState";
/** Hairline's empty filing drawer: it opens under the pointer and there is nothing in it yet. */
export function Empty({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return <div className="rounded-lg border bg-sheet py-10"><EmptyState title={title} description={text} actions={action} icon={<div className="w-40 [--hairline-edge:var(--ink-3)] [--hairline-hi:var(--green)] [--hairline-lo:var(--rule)] [--hairline-mid:var(--rule-strong)] [--hairline-plate:var(--sheet)]"><Drawer theme="light" intensity={0.5} /></div>} /></div>;
}
