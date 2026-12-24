ALTER TABLE `salary_records` ADD `items` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `salary_records` ADD `designation` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `staff` ADD `pay_items` text DEFAULT '[]' NOT NULL;