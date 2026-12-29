CREATE TABLE `pth_cloud_payment_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`request_key` text NOT NULL,
	`learner_id` text NOT NULL,
	`product` text NOT NULL,
	`booking_id` text,
	`entitlement_id` text,
	`amount_cents` integer NOT NULL,
	`outcome` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_payment_amount" CHECK(("pth_cloud_payment_attempts"."product"='single' and "pth_cloud_payment_attempts"."amount_cents"=15800 and "pth_cloud_payment_attempts"."booking_id" is not null) or ("pth_cloud_payment_attempts"."product"='four_class' and "pth_cloud_payment_attempts"."amount_cents"=56800 and "pth_cloud_payment_attempts"."booking_id" is null) or ("pth_cloud_payment_attempts"."product"='annual' and "pth_cloud_payment_attempts"."amount_cents"=99800 and "pth_cloud_payment_attempts"."booking_id" is null)),
	CONSTRAINT "pth_cloud_payment_outcome" CHECK("pth_cloud_payment_attempts"."outcome" in ('failed','succeeded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_payment_attempts_request_key_unique` ON `pth_cloud_payment_attempts` (`request_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_single_success` ON `pth_cloud_payment_attempts` (`booking_id`) WHERE "pth_cloud_payment_attempts"."outcome"='succeeded' and "pth_cloud_payment_attempts"."booking_id" is not null;--> statement-breakpoint
CREATE INDEX `pth_cloud_payment_learner` ON `pth_cloud_payment_attempts` (`learner_id`);--> statement-breakpoint
CREATE TABLE `pth_cloud_payment_refunds` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text NOT NULL,
	`actor` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `pth_cloud_payment_attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_payment_refunds_payment_id_unique` ON `pth_cloud_payment_refunds` (`payment_id`);--> statement-breakpoint
CREATE TABLE `pth_cloud_reminder_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`kind` text NOT NULL,
	`state` text DEFAULT 'prepared' NOT NULL,
	`actor` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_reminder_kind_check" CHECK("pth_cloud_reminder_outbox"."kind" in ('confirmation','cancellation','reminder')),
	CONSTRAINT "pth_cloud_reminder_state" CHECK("pth_cloud_reminder_outbox"."state" in ('prepared','withdrawn'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_reminder_kind` ON `pth_cloud_reminder_outbox` (`booking_id`,`kind`);--> statement-breakpoint
ALTER TABLE `pth_cloud_entitlements` ADD `status` text DEFAULT 'active' NOT NULL;