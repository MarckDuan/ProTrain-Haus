CREATE TABLE `pth_cloud_entitlement_audit` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mutation_id` text NOT NULL,
	`entitlement_id` text,
	`booking_id` text,
	`session_id` text,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_entitlement_audit_mutation_id_unique` ON `pth_cloud_entitlement_audit` (`mutation_id`);--> statement-breakpoint
CREATE INDEX `pth_cloud_credit_audit_entitlement` ON `pth_cloud_entitlement_audit` (`entitlement_id`,`seq`);--> statement-breakpoint
CREATE TABLE `pth_cloud_entitlement_eligibility` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`product` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_eligible_product" CHECK("pth_cloud_entitlement_eligibility"."product" in ('four_class','annual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_eligible_product_unique` ON `pth_cloud_entitlement_eligibility` (`session_id`,`product`);--> statement-breakpoint
CREATE TABLE `pth_cloud_entitlement_learners` (
	`id` text PRIMARY KEY NOT NULL,
	`entitlement_id` text NOT NULL,
	`learner_id` text NOT NULL,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_entitled_learner_unique` ON `pth_cloud_entitlement_learners` (`entitlement_id`,`learner_id`);--> statement-breakpoint
CREATE TABLE `pth_cloud_entitlement_periods` (
	`id` text PRIMARY KEY NOT NULL,
	`entitlement_id` text NOT NULL,
	`period` integer NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`credit_limit` integer NOT NULL,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_period_credit_limit" CHECK("pth_cloud_entitlement_periods"."credit_limit" in (1,4))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_period_unique` ON `pth_cloud_entitlement_periods` (`entitlement_id`,`period`);--> statement-breakpoint
CREATE TABLE `pth_cloud_entitlement_uses` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`entitlement_id` text NOT NULL,
	`period_id` text NOT NULL,
	`state` text NOT NULL,
	`last_mutation` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`period_id`) REFERENCES `pth_cloud_entitlement_periods`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_credit_state" CHECK("pth_cloud_entitlement_uses"."state" in ('held','redeemed','released','review'))
);
--> statement-breakpoint
CREATE INDEX `pth_cloud_credit_period_state` ON `pth_cloud_entitlement_uses` (`period_id`,`state`);--> statement-breakpoint
CREATE TABLE `pth_cloud_entitlements` (
	`id` text PRIMARY KEY NOT NULL,
	`product` text NOT NULL,
	`owner_id` text NOT NULL,
	`reference` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "pth_cloud_product" CHECK("pth_cloud_entitlements"."product" in ('four_class','annual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_entitlements_reference_unique` ON `pth_cloud_entitlements` (`reference`);