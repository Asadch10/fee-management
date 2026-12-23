import { and, desc, eq } from "drizzle-orm";
import { DEFAULT_CONFIGS, TEMPLATE_LABELS, type TemplateConfig } from "@/lib/docs/config";
import { AppError, newId } from "@/lib/utils";
import * as s from "../db/schema";
import { audit, commit, need, type Ctx } from "../context";

export async function latestVersion(ctx: Ctx, templateId: string) {
  const [v] = await ctx.db.list(s.templateVersions, { where: eq(s.templateVersions.templateId, templateId), orderBy: desc(s.templateVersions.version), limit: 1 });
  if (!v) throw new AppError("Template not found", 404);
  return v;
}
export async function defaultTemplate(ctx: Ctx, type: s.TemplateType) {
  const t = await ctx.db.find(s.templates, and(eq(s.templates.type, type), eq(s.templates.isDefault, true)));
  if (!t) throw new AppError(`Choose a default ${TEMPLATE_LABELS[type].toLowerCase()} template in Templates`);
  return { template: t, version: await latestVersion(ctx, t.id) };
}
/** Saving never edits a version. It appends the next one, so documents already issued keep theirs. */
export async function saveTemplate(ctx: Ctx, templateId: string, config: TemplateConfig, name: string) {
  need(ctx, "templates.edit");
  const t = await ctx.db.get(s.templates, templateId, "Template");
  if (t.archived) throw new AppError("Restore this template before editing it");
  const last = await latestVersion(ctx, templateId), id = newId();
  await commit(ctx, [
    ctx.db.insert(s.templateVersions, { id, templateId, version: last.version + 1, config, createdBy: ctx.user.id }), ctx.db.update(s.templates, { name }, eq(s.templates.id, templateId)),
    audit(ctx, { action: "template.save", entity: "template", entityId: templateId, label: `${name}, version ${last.version + 1}`, old: last.config, new: config }),
  ]);
  return last.version + 1;
}
export async function createTemplate(ctx: Ctx, type: s.TemplateType, name: string, copyFrom?: string) {
  need(ctx, "templates.edit");
  const config = copyFrom ? (await latestVersion(ctx, copyFrom)).config : DEFAULT_CONFIGS[type], id = newId();
  await commit(ctx, [ctx.db.insert(s.templates, { id, type, name }), ctx.db.insert(s.templateVersions, { id: newId(), templateId: id, version: 1, config, createdBy: ctx.user.id }), audit(ctx, { action: "template.create", entity: "template", entityId: id, label: name })]);
  return id;
}
export async function setTemplateState(ctx: Ctx, id: string, op: "default" | "archive" | "restore") {
  need(ctx, "templates.edit");
  const t = await ctx.db.get(s.templates, id, "Template");
  if (op === "archive" && t.isDefault) throw new AppError("Make another template the default first");
  if (op === "default" && t.archived) throw new AppError("Restore this template first");
  await commit(ctx, [
    ...(op === "default" ? [ctx.db.update(s.templates, { isDefault: false }, eq(s.templates.type, t.type)), ctx.db.update(s.templates, { isDefault: true }, eq(s.templates.id, id))] : [ctx.db.update(s.templates, { archived: op === "archive" }, eq(s.templates.id, id))]),
    audit(ctx, { action: `template.${op}`, entity: "template", entityId: id, label: t.name }),
  ]);
}
