ALTER TABLE `payment_methods` ADD `kind` text;--> statement-breakpoint
-- Schools now have two ways to be paid: cash and online. The older methods are archived, not deleted, because past payments point at them.
UPDATE payment_methods SET kind = 'cash', sort_order = 0, active = 1 WHERE name = 'Cash';--> statement-breakpoint
INSERT INTO payment_methods (id, tenant_id, name, account_id, kind, requires_reference, requires_proof, show_on_challan, qr_key, show_qr, sort_order, active, created_at)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))), m.tenant_id, 'Online', m.account_id, 'online', 1, 1, 0, m.qr_key, m.show_qr, 1, 1, unixepoch() * 1000
FROM payment_methods m WHERE m.id = (SELECT x.id FROM payment_methods x WHERE x.tenant_id = m.tenant_id AND x.kind IS NULL ORDER BY x.active DESC, x.show_qr DESC, x.qr_key IS NULL, x.name <> 'Bank transfer', x.sort_order LIMIT 1);--> statement-breakpoint
UPDATE staff SET method_id = (SELECT o.id FROM payment_methods o WHERE o.tenant_id = staff.tenant_id AND o.kind = 'online') WHERE method_id IN (SELECT id FROM payment_methods WHERE kind IS NULL);--> statement-breakpoint
UPDATE payment_methods SET active = 0 WHERE kind IS NULL;--> statement-breakpoint
-- The standard wording mentioned bank transfer. Only templates still using that exact wording get a new version.
INSERT INTO template_versions (id, tenant_id, template_id, version, config, created_by, created_at)
SELECT lower(hex(randomblob(16))), v.tenant_id, v.template_id, v.version + 1, json_set(v.config, '$.instructions', 'Pay at the school office before the due date. Bring this challan with you.'), 'system', unixepoch() * 1000
FROM template_versions v JOIN document_templates t ON t.id = v.template_id AND t.tenant_id = v.tenant_id
WHERE t.type = 'challan' AND json_extract(v.config, '$.instructions') = 'Pay at the school office or by bank transfer before the due date. Bring this challan with you.' AND v.version = (SELECT max(x.version) FROM template_versions x WHERE x.template_id = v.template_id AND x.tenant_id = v.tenant_id);
