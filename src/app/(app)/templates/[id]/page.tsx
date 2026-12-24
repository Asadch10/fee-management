import type { Metadata } from "next";
import { Page } from "@/components/page";
import { TemplateEditor } from "@/components/template-editor";
import { TEMPLATE_LABELS } from "@/lib/docs/config";
import { formatInstant } from "@/lib/dates";
import { templateDetail } from "@/server/queries";
import { found, pageCtx } from "@/server/request";
import { paymentBlock, schoolBlock } from "@/server/services/challans";
export const metadata: Metadata = { title: "Edit template" };
export default async function Template({ params }: { params: Promise<{ id: string }> }) {
  const c = await pageCtx("templates.edit"), { t, versions, real } = await found(templateDetail(c, (await params).id));
  const payment = t.type === "challan" ? await paymentBlock(c) : undefined;
  return <Page wide title={`${TEMPLATE_LABELS[t.type]} template`} back={{ href: "/templates", label: "Templates" }}><TemplateEditor key={versions[0].version} id={t.id} type={t.type} name={t.name} archived={t.archived} school={schoolBlock(c)} payment={payment} real={real} versions={versions.map((v) => ({ version: v.version, at: formatInstant(v.at, c.school.timezone), config: v.config }))} /></Page>;
}
