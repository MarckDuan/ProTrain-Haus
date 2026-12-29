CREATE TABLE `pth_cloud_activity_registrations` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`entitlement_id` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entitlement_id`) REFERENCES `pth_cloud_entitlements`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pth_cloud_activity_entitlement` ON `pth_cloud_activity_registrations` (`entitlement_id`);--> statement-breakpoint
CREATE TABLE `pth_cloud_certificate_eligibility` (
	`session_id` text PRIMARY KEY NOT NULL,
	`enabled` integer NOT NULL,
	`actor` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_certificate_enabled" CHECK("pth_cloud_certificate_eligibility"."enabled" in (0,1))
);
--> statement-breakpoint
CREATE TABLE `pth_cloud_certificates` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`issued_by` text NOT NULL,
	`issued_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`revoked_by` text,
	`revoked_at` text,
	FOREIGN KEY (`booking_id`) REFERENCES `pth_cloud_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_certificate_revocation" CHECK(("pth_cloud_certificates"."revoked_by" is null and "pth_cloud_certificates"."revoked_at" is null) or ("pth_cloud_certificates"."revoked_by" is not null and "pth_cloud_certificates"."revoked_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_certificates_code_unique` ON `pth_cloud_certificates` (`code`);--> statement-breakpoint
CREATE TABLE `pth_cloud_member_activities` (
	`session_id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
