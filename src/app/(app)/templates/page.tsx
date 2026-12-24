import type { Metadata } from "next";
import Link from "next/link";
import { createTemplate, setTemplateState } from "@/app/actions";
import { ActionButton } from "@/components/form";
import { Page, Section, Sheet } from "@/components/page";
import { DEFAULT_CONFIGS, TEMPLATE_LABELS } from "@/lib/docs/config";
import { formatInstant } from "@/lib/dates";
import type { TemplateType } from "@/server/db/schema";
import { templateList } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Templates" };
export default async function Templates() {
  const c = await pageCtx("templates.edit"), list = await templateList(c);
  return <Page title="Document templates"><p className="-mt-3 mb-8 max-w-[64ch] text-ink-2">Each save makes a new version. Documents already issued keep the version they were printed with. Salary slips use the logo, colour and labels of the salary voucher.</p>{(Object.keys(DEFAULT_CONFIGS) as TemplateType[]).map((type) => { const rows = list.filter((t) => t.type === type), base = rows.find((t) => t.isDefault); return <Section key={type} title={TEMPLATE_LABELS[type]} actions={<ActionButton action={createTemplate} input={{ type, name: `${TEMPLATE_LABELS[type]} ${rows.length + 1}`, copyFrom: base?.id }} label="Make a copy" done="Template added" />}><Sheet><ul className="divide-y">{rows.map((t) => <li key={t.id} className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2"><Link href={`/templates/${t.id}`} className={`min-w-0 flex-1 hover:text-green ${t.archived ? "text-ink-3" : ""}`}>{t.name}<span className="block text-[13px] text-ink-3">Version {t.version}, {formatInstant(t.at, c.school.timezone)}{t.archived && ", archived"}</span></Link>{t.isDefault ? <span className="text-sm text-green-deep">Used for new documents</span> : <>{!t.archived && <ActionButton action={setTemplateState} input={{ id: t.id, op: "default" }} label="Use for new documents" size="sm" variant="ghost" done="Default changed" />}<ActionButton action={setTemplateState} input={{ id: t.id, op: t.archived ? "restore" : "archive" }} label={t.archived ? "Restore" : "Archive"} size="sm" variant="ghost" /></>}</li>)}</ul></Sheet></Section>; })}</Page>;
}
