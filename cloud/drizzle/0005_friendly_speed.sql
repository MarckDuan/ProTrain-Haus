CREATE TABLE `pth_cloud_centre_staff` (
	`actor_id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`centre_id` text,
	`assigned_by` text NOT NULL,
	`assigned_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`centre_id`) REFERENCES `pth_cloud_centres`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pth_cloud_staff_scope" CHECK(("pth_cloud_centre_staff"."role"='manager' and "pth_cloud_centre_staff"."centre_id" is null) or ("pth_cloud_centre_staff"."role"='instructor' and "pth_cloud_centre_staff"."centre_id" is not null))
);
--> statement-breakpoint
CREATE TABLE `pth_cloud_centres` (
	`id` text PRIMARY KEY NOT NULL,
	`name_en` text NOT NULL,
	`name_zh` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pth_cloud_schedule_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`actor` text NOT NULL,
	`version` integer NOT NULL,
	`from_centre` text NOT NULL,
	`to_centre` text NOT NULL,
	`from_capacity` integer,
	`to_capacity` integer NOT NULL,
	`to_status` text NOT NULL,
	`at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `pth_cloud_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pth_cloud_schedule_version` ON `pth_cloud_schedule_audit` (`session_id`,`version`);--> statement-breakpoint
ALTER TABLE `pth_cloud_sessions` ADD `schedule_version` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
INSERT INTO pth_cloud_centres(id,name_en,name_zh,created_by) VALUES ('demo-main','Main centre','主中心','demo-migration'),('demo-branch','Branch centre','分中心','demo-migration');
--> statement-breakpoint
INSERT INTO pth_cloud_centre_staff(actor_id,role,centre_id,assigned_by) VALUES ('demo-manager','manager',NULL,'demo-migration'),('demo-main-instructor','instructor','demo-main','demo-migration'),('demo-branch-instructor','instructor','demo-branch','demo-migration');
