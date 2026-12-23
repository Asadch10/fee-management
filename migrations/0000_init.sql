CREATE TABLE `academic_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_name` ON `academic_sessions` (`tenant_id`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_one_active` ON `academic_sessions` (`tenant_id`) WHERE status = 'active';--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `account_user` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `cash_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `accounts_tenant` ON `cash_accounts` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `payment_allocations` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`payment_id` text NOT NULL,
	`challan_id` text NOT NULL,
	`amount_paisa` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `allocations_challan` ON `payment_allocations` (`tenant_id`,`challan_id`);--> statement-breakpoint
CREATE INDEX `allocations_payment` ON `payment_allocations` (`tenant_id`,`payment_id`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`user_name` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`label` text NOT NULL,
	`old_value` text,
	`new_value` text,
	`reason` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_time` ON `audit_log` (`tenant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_entity` ON `audit_log` (`tenant_id`,`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `cashbook_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`account_id` text NOT NULL,
	`amount_paisa` integer NOT NULL,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`once_key` text NOT NULL,
	`date` text NOT NULL,
	`description` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cashbook_once` ON `cashbook_entries` (`tenant_id`,`once_key`);--> statement-breakpoint
CREATE INDEX `cashbook_date` ON `cashbook_entries` (`tenant_id`,`account_id`,`date`);--> statement-breakpoint
CREATE TABLE `challan_prints` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`challan_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `prints_challan` ON `challan_prints` (`tenant_id`,`challan_id`);--> statement-breakpoint
CREATE TABLE `challans` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`number` text,
	`student_id` text NOT NULL,
	`session_id` text NOT NULL,
	`class_id` text NOT NULL,
	`section_id` text,
	`month` text NOT NULL,
	`lifecycle` text DEFAULT 'DRAFT' NOT NULL,
	`due_date` text NOT NULL,
	`lines` text NOT NULL,
	`discounts` text NOT NULL,
	`net_paisa` integer NOT NULL,
	`include_previous` integer DEFAULT true NOT NULL,
	`previous_paisa` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`fee_version_id` text,
	`template_id` text NOT NULL,
	`template_version_id` text,
	`snapshot` text,
	`issued_at` integer,
	`issued_by` text,
	`voided_at` integer,
	`void_reason` text,
	`replaces_id` text,
	`job_id` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `challans_number` ON `challans` (`tenant_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `challans_one_per_month` ON `challans` (`tenant_id`,`student_id`,`month`) WHERE lifecycle <> 'VOID';--> statement-breakpoint
CREATE INDEX `challans_month` ON `challans` (`tenant_id`,`month`,`lifecycle`);--> statement-breakpoint
CREATE INDEX `challans_student` ON `challans` (`tenant_id`,`student_id`);--> statement-breakpoint
CREATE TABLE `classes` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`session_id` text NOT NULL,
	`teacher_staff_id` text,
	`fee_package_id` text,
	`capacity` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `classes_code` ON `classes` (`tenant_id`,`code`);--> statement-breakpoint
CREATE INDEX `classes_session` ON `classes` (`tenant_id`,`session_id`);--> statement-breakpoint
CREATE TABLE `counters` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`key` text NOT NULL,
	`value` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `counters_key` ON `counters` (`tenant_id`,`key`);--> statement-breakpoint
CREATE TABLE `custom_fields` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`target` text NOT NULL,
	`label` text NOT NULL,
	`type` text NOT NULL,
	`options` text,
	`required` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `fields_tenant` ON `custom_fields` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `designations` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `designations_tenant` ON `designations` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `discount_types` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`unit` text NOT NULL,
	`value` integer DEFAULT 0 NOT NULL,
	`tiers` text,
	`component_ids` text,
	`requires_reason` integer DEFAULT true NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `discounts_tenant` ON `discount_types` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`session_id` text NOT NULL,
	`class_id` text NOT NULL,
	`section_id` text,
	`outcome` text DEFAULT 'current' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollment_once` ON `enrollments` (`tenant_id`,`student_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `enrollment_class` ON `enrollments` (`tenant_id`,`class_id`);--> statement-breakpoint
CREATE TABLE `expense_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `categories_tenant` ON `expense_categories` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`title` text NOT NULL,
	`category_id` text NOT NULL,
	`amount_paisa` integer NOT NULL,
	`date` text NOT NULL,
	`method_id` text NOT NULL,
	`account_id` text NOT NULL,
	`description` text,
	`receipt_file_id` text,
	`recorded_by_name` text NOT NULL,
	`reversed_at` integer,
	`reversed_on` text,
	`reversal_reason` text,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expenses_date` ON `expenses` (`tenant_id`,`date`);--> statement-breakpoint
CREATE TABLE `families` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `families_code` ON `families` (`tenant_id`,`code`);--> statement-breakpoint
CREATE TABLE `family_link_history` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`action` text NOT NULL,
	`from_family_id` text,
	`to_family_id` text,
	`reason` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `family_history` ON `family_link_history` (`tenant_id`,`student_id`);--> statement-breakpoint
CREATE TABLE `fee_components` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`gl_label` text NOT NULL,
	`recurring` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `components_tenant` ON `fee_components` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `fee_packages` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`items` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `packages_tenant` ON `fee_packages` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `student_fee_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`effective_month` text NOT NULL,
	`items` text NOT NULL,
	`discounts` text NOT NULL,
	`previous` text,
	`reason` text NOT NULL,
	`user_id` text NOT NULL,
	`user_name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `fee_versions` ON `student_fee_versions` (`tenant_id`,`student_id`,`effective_month`);--> statement-breakpoint
CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`hash` text NOT NULL,
	`uploaded_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `files_key_unique` ON `files` (`key`);--> statement-breakpoint
CREATE INDEX `files_hash` ON `files` (`tenant_id`,`hash`);--> statement-breakpoint
CREATE TABLE `generation_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`params` text NOT NULL,
	`student_ids` text NOT NULL,
	`cursor` integer DEFAULT 0 NOT NULL,
	`created` integer DEFAULT 0 NOT NULL,
	`skipped` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `jobs_tenant` ON `generation_jobs` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `guardians` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`phone_digits` text,
	`cnic_enc` text,
	`cnic_hash` text,
	`cnic_last` text,
	`address` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `guardians_cnic` ON `guardians` (`tenant_id`,`cnic_hash`);--> statement-breakpoint
CREATE INDEX `guardians_phone` ON `guardians` (`tenant_id`,`phone_digits`);--> statement-breakpoint
CREATE TABLE `ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`session_id` text NOT NULL,
	`type` text NOT NULL,
	`kind` text NOT NULL,
	`amount_paisa` integer NOT NULL,
	`challan_id` text,
	`payment_id` text,
	`once_key` text NOT NULL,
	`month` text NOT NULL,
	`date` text NOT NULL,
	`note` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_once` ON `ledger_entries` (`tenant_id`,`once_key`);--> statement-breakpoint
CREATE INDEX `ledger_student` ON `ledger_entries` (`tenant_id`,`student_id`);--> statement-breakpoint
CREATE INDEX `ledger_date` ON `ledger_entries` (`tenant_id`,`date`,`type`);--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role_id` text NOT NULL,
	`staff_id` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memberships_user_id_unique` ON `memberships` (`user_id`);--> statement-breakpoint
CREATE INDEX `memberships_tenant` ON `memberships` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`account_id` text NOT NULL,
	`requires_reference` integer DEFAULT false NOT NULL,
	`requires_proof` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `methods_tenant` ON `payment_methods` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`challan_id` text,
	`amount_paisa` integer NOT NULL,
	`method_id` text NOT NULL,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`reference` text,
	`proof_file_id` text,
	`manual` integer DEFAULT false NOT NULL,
	`note` text,
	`state` text NOT NULL,
	`receipt_no` text,
	`receipt_snapshot` text,
	`receipt_template_version_id` text,
	`recorded_by` text NOT NULL,
	`recorded_by_name` text NOT NULL,
	`decided_by` text,
	`decided_by_name` text,
	`decided_at` integer,
	`decision_note` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_reference` ON `payments` (`tenant_id`,`method_id`,`reference`) WHERE reference is not null and state <> 'REJECTED';--> statement-breakpoint
CREATE UNIQUE INDEX `payments_receipt` ON `payments` (`tenant_id`,`receipt_no`);--> statement-breakpoint
CREATE INDEX `payments_student` ON `payments` (`tenant_id`,`student_id`);--> statement-breakpoint
CREATE INDEX `payments_date` ON `payments` (`tenant_id`,`date`);--> statement-breakpoint
CREATE INDEX `payments_state` ON `payments` (`tenant_id`,`state`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rate_limit_key` ON `rate_limit` (`key`);--> statement-breakpoint
CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`permissions` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roles_key` ON `roles` (`tenant_id`,`key`);--> statement-breakpoint
CREATE TABLE `salary_history` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`salary_paisa` integer NOT NULL,
	`effective_month` text NOT NULL,
	`reason` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `salary_history_staff` ON `salary_history` (`tenant_id`,`staff_id`);--> statement-breakpoint
CREATE TABLE `salary_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`record_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`amount_paisa` integer NOT NULL,
	`method_id` text NOT NULL,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`reference` text,
	`voucher_no` text NOT NULL,
	`snapshot` text NOT NULL,
	`template_version_id` text NOT NULL,
	`reversed_at` integer,
	`reversal_reason` text,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `voucher_no` ON `salary_payments` (`tenant_id`,`voucher_no`);--> statement-breakpoint
CREATE INDEX `salary_payments_record` ON `salary_payments` (`tenant_id`,`record_id`);--> statement-breakpoint
CREATE INDEX `salary_payments_date` ON `salary_payments` (`tenant_id`,`date`);--> statement-breakpoint
CREATE TABLE `salary_records` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`month` text NOT NULL,
	`basic_paisa` integer NOT NULL,
	`allowances_paisa` integer DEFAULT 0 NOT NULL,
	`bonus_paisa` integer DEFAULT 0 NOT NULL,
	`deductions_paisa` integer DEFAULT 0 NOT NULL,
	`advances_paisa` integer DEFAULT 0 NOT NULL,
	`net_paisa` integer NOT NULL,
	`note` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `salary_once` ON `salary_records` (`tenant_id`,`staff_id`,`month`);--> statement-breakpoint
CREATE TABLE `sections` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`class_id` text NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sections_name` ON `sections` (`tenant_id`,`class_id`,`name`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `staff` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`photo_key` text,
	`phone` text,
	`cnic_enc` text,
	`cnic_hash` text,
	`cnic_last` text,
	`designation_id` text,
	`joining_date` text NOT NULL,
	`salary_paisa` integer NOT NULL,
	`method_id` text,
	`status` text DEFAULT 'active' NOT NULL,
	`custom` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_code` ON `staff` (`tenant_id`,`code`);--> statement-breakpoint
CREATE TABLE `student_guardians` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`student_id` text NOT NULL,
	`guardian_id` text NOT NULL,
	`relation` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `student_guardian_once` ON `student_guardians` (`tenant_id`,`student_id`,`relation`);--> statement-breakpoint
CREATE INDEX `student_guardian_g` ON `student_guardians` (`tenant_id`,`guardian_id`);--> statement-breakpoint
CREATE TABLE `students` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`code` text NOT NULL,
	`admission_no` text NOT NULL,
	`name` text NOT NULL,
	`photo_key` text,
	`gender` text NOT NULL,
	`dob` text,
	`admission_date` text NOT NULL,
	`address` text,
	`family_id` text,
	`session_id` text NOT NULL,
	`class_id` text NOT NULL,
	`section_id` text,
	`class_admission_date` text,
	`status` text DEFAULT 'active' NOT NULL,
	`custom` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `students_code` ON `students` (`tenant_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `students_admission` ON `students` (`tenant_id`,`admission_no`);--> statement-breakpoint
CREATE INDEX `students_class` ON `students` (`tenant_id`,`class_id`,`status`);--> statement-breakpoint
CREATE INDEX `students_family` ON `students` (`tenant_id`,`family_id`);--> statement-breakpoint
CREATE TABLE `template_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`template_id` text NOT NULL,
	`version` integer NOT NULL,
	`config` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `template_version` ON `template_versions` (`tenant_id`,`template_id`,`version`);--> statement-breakpoint
CREATE TABLE `document_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `templates_tenant` ON `document_templates` (`tenant_id`,`type`);--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`logo_key` text,
	`signature_key` text,
	`address` text NOT NULL,
	`phone` text NOT NULL,
	`email` text NOT NULL,
	`principal_name` text NOT NULL,
	`timezone` text DEFAULT 'Asia/Karachi' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`settings` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_code_unique` ON `tenants` (`code`);--> statement-breakpoint
CREATE TABLE `account_transfers` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`from_account_id` text,
	`to_account_id` text,
	`amount_paisa` integer NOT NULL,
	`date` text NOT NULL,
	`note` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `transfers_tenant` ON `account_transfers` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`platform_role` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
