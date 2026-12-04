CREATE TABLE `aiRuns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('study_pack','scan_paper','predict_questions') NOT NULL,
	`subject` varchar(120),
	`form` varchar(32),
	`inputSummary` text,
	`resultJson` text,
	`status` enum('completed','failed') NOT NULL DEFAULT 'completed',
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiRuns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `paperSubmissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`qualification` enum('JCE','MSCE') NOT NULL,
	`form` varchar(32) NOT NULL,
	`subject` varchar(120) NOT NULL,
	`year` int NOT NULL,
	`paperType` enum('question_paper','answer_key','marking_scheme','mock_paper','study_notes') NOT NULL,
	`sourceUrl` varchar(1000),
	`storageKey` varchar(512),
	`note` text,
	`submitterLabel` varchar(120) NOT NULL DEFAULT 'Anonymous learner',
	`uploaderUserId` int,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`moderationNote` text,
	`reviewedBy` int,
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `paperSubmissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `papers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`qualification` enum('JCE','MSCE') NOT NULL,
	`form` varchar(32) NOT NULL,
	`subject` varchar(120) NOT NULL,
	`year` int NOT NULL,
	`paperType` enum('question_paper','answer_key','marking_scheme','mock_paper','study_notes') NOT NULL,
	`description` text,
	`sourceUrl` varchar(1000),
	`sourceLabel` varchar(255),
	`storageKey` varchar(512),
	`rightsStatus` enum('link_only','permission_cleared','user_owned','public_domain','pending_review','rejected') NOT NULL DEFAULT 'link_only',
	`status` enum('draft','published','pending','rejected') NOT NULL DEFAULT 'draft',
	`pageCount` int,
	`uploaderUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `papers_id` PRIMARY KEY(`id`)
);
