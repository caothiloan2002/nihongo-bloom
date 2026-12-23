CREATE TABLE `lesson_shares` (
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `lesson_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `user` ADD `locked_until` integer;--> statement-breakpoint
ALTER TABLE `user` ADD `last_login_at` integer;--> statement-breakpoint
UPDATE `user` SET `last_login_at` = (SELECT max(`s`.`created_at`) FROM `session` AS `s` WHERE `s`.`user_id` = `user`.`id`);
