ALTER TABLE `payments` MODIFY COLUMN `purpose` ENUM('wallet_topup','subscription','support') NOT NULL;
--> statement-breakpoint
ALTER TABLE `payments` ADD COLUMN `note` varchar(320);