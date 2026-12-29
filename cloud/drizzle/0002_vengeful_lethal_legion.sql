CREATE TABLE `pth_cloud_review_actors` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`centre_id` text,
	CONSTRAINT "pth_cloud_review_actor_role" CHECK("pth_cloud_review_actors"."role" in ('manager','instructor','guest')),
	CONSTRAINT "pth_cloud_review_actor_centre" CHECK(("pth_cloud_review_actors"."role"='instructor' and "pth_cloud_review_actors"."centre_id" is not null) or ("pth_cloud_review_actors"."role"<>'instructor' and "pth_cloud_review_actors"."centre_id" is null))
);
--> statement-breakpoint
CREATE TABLE `pth_cloud_review_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`at` integer NOT NULL,
	`issued_by` text NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `pth_cloud_review_actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pth_cloud_review_codes` (
	`digest` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`consume_nonce` text,
	FOREIGN KEY (`actor_id`) REFERENCES `pth_cloud_review_actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pth_cloud_review_code_actor` ON `pth_cloud_review_codes` (`actor_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `pth_cloud_review_sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`actor_id`) REFERENCES `pth_cloud_review_actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pth_cloud_review_session_actor` ON `pth_cloud_review_sessions` (`actor_id`,`expires_at`);--> statement-breakpoint
ALTER TABLE `pth_cloud_entitlement_audit` ADD `actor` text DEFAULT 'demo-engineer' NOT NULL;