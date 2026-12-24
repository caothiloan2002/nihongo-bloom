CREATE TABLE `listening_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`lesson_id` text,
	`data` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `listening_lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `listening_drafts_user_idx` ON `listening_drafts` (`user_id`);--> statement-breakpoint
CREATE TABLE `listening_lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`no` integer NOT NULL,
	`title` text NOT NULL,
	`title_ja` text DEFAULT '' NOT NULL,
	`level` text DEFAULT 'N3' NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`video_id` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `listening_lessons_user_idx` ON `listening_lessons` (`user_id`,`no`);--> statement-breakpoint
CREATE TABLE `listening_sentence_progress` (
	`user_id` text NOT NULL,
	`sentence_id` text NOT NULL,
	`practised_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`user_id`, `sentence_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sentence_id`) REFERENCES `listening_sentences`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `listening_sentences` (
	`id` text PRIMARY KEY NOT NULL,
	`lesson_id` text NOT NULL,
	`pos` integer NOT NULL,
	`start_ms` integer NOT NULL,
	`end_ms` integer NOT NULL,
	`script` text NOT NULL,
	`cues_vi` text DEFAULT '' NOT NULL,
	`pause_factor` real DEFAULT 1.2 NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `listening_lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `listening_sentences_lesson_idx` ON `listening_sentences` (`lesson_id`,`pos`);