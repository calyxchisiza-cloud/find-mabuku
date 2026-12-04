ALTER TABLE `educationalResources` MODIFY COLUMN `qualification` varchar(120);--> statement-breakpoint
ALTER TABLE `paperSubmissions` MODIFY COLUMN `qualification` varchar(120) NOT NULL;--> statement-breakpoint
ALTER TABLE `papers` MODIFY COLUMN `qualification` varchar(120) NOT NULL;