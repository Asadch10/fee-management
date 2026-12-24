ALTER TABLE `payment_methods` ADD `account_title` text;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD `account_number` text;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD `show_on_challan` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD `qr_key` text;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD `show_qr` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Every challan template gets the new design as its next version. Issued challans keep pointing at the version they were printed with.
INSERT INTO template_versions (id, tenant_id, template_id, version, config, created_by, created_at)
SELECT lower(hex(randomblob(16))), v.tenant_id, v.template_id, v.version + 1, json_set(v.config, '$.design', 'modern'), 'system', unixepoch() * 1000
FROM template_versions v JOIN document_templates t ON t.id = v.template_id AND t.tenant_id = v.tenant_id
WHERE t.type = 'challan' AND json_extract(v.config, '$.design') IS NULL AND v.version = (SELECT max(x.version) FROM template_versions x WHERE x.template_id = v.template_id AND x.tenant_id = v.tenant_id);
