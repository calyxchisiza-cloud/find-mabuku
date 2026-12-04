CREATE TABLE `resourceSubmissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`resourceType` enum('textbook','workbook','revision_guide','teacher_guide','dictionary','syllabus','course_material','other') NOT NULL,
	`curriculum` varchar(120) NOT NULL DEFAULT 'Malawi curriculum',
	`qualification` varchar(120),
	`form` varchar(32) NOT NULL,
	`subject` varchar(120) NOT NULL,
	`publisher` varchar(255),
	`year` int,
	`description` text,
	`sourceUrl` varchar(1000),
	`storageKey` varchar(512),
	`submitterLabel` varchar(120) NOT NULL DEFAULT 'Community member',
	`uploaderUserId` int,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`moderationNote` text,
	`reviewedBy` int,
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `resourceSubmissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `savedItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`itemType` enum('paper','resource') NOT NULL,
	`itemId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `savedItems_id` PRIMARY KEY(`id`),
	CONSTRAINT `savedItems_user_item` UNIQUE(`userId`,`itemType`,`itemId`)
);
