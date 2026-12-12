CREATE TABLE `pth_cloud_audit` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mutation_id` text NOT NULL,
	`booking_id` text NOT NULL,
	`session_id` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_audit_mutation_id_unique` ON `pth_cloud_audit` (`mutation_id`);--> statement-breakpoint
CREATE INDEX `pth_cloud_audit_session` ON `pth_cloud_audit` (`session_id`,`seq`);--> statement-breakpoint
CREATE TABLE `pth_cloud_bookings` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`session_id` text NOT NULL,
	`learner_id` text NOT NULL,
	`request_key` text NOT NULL,
	`status` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`last_mutation` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_booking_status" CHECK("pth_cloud_bookings"."status" in ('requested','confirmed','waitlisted','cancelled','attended','no_show')),
	CONSTRAINT "pth_cloud_synthetic_id" CHECK("pth_cloud_bookings"."learner_id" glob 'demo-*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_bookings_id_unique` ON `pth_cloud_bookings` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_bookings_request_key_unique` ON `pth_cloud_bookings` (`request_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_one_active` ON `pth_cloud_bookings` (`session_id`,`learner_id`) WHERE "pth_cloud_bookings"."status" in ('requested','confirmed','waitlisted','attended','no_show');--> statement-breakpoint
CREATE INDEX `pth_cloud_session_status_fifo` ON `pth_cloud_bookings` (`session_id`,`status`,`seq`);--> statement-breakpoint
CREATE TABLE `pth_cloud_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`programme` text NOT NULL,
	`title_en` text NOT NULL,
	`title_zh` text NOT NULL,
	`centre_id` text DEFAULT 'demo-main' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`capacity` integer,
	CONSTRAINT "pth_cloud_session_status" CHECK("pth_cloud_sessions"."status" in ('planned','open','cancelled')),
	CONSTRAINT "pth_cloud_session_capacity" CHECK(("pth_cloud_sessions"."capacity" is null or "pth_cloud_sessions"."capacity">0) and ("pth_cloud_sessions"."status"<>'open' or "pth_cloud_sessions"."capacity" is not null))
);
