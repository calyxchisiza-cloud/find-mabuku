ALTER TABLE `resourceSubmissions` ADD `author` varchar(255);
--> statement-breakpoint
ALTER TABLE `resourceSubmissions` ADD `autoReviewStatus` enum('queued','validating','approved','rejected','needs_review');
--> statement-breakpoint
ALTER TABLE `resourceSubmissions` ADD `autoReviewId` varchar(64);
--> statement-breakpoint
ALTER TABLE `resourceSubmissions` ADD `autoReviewChecks` text;
