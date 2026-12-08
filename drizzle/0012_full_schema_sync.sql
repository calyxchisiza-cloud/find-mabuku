-- Full schema sync migration (idempotent — safe to run on existing databases).
-- All CREATE TABLE use IF NOT EXISTS; ALTER TABLE uses ADD COLUMN IF NOT EXISTS;
-- CREATE INDEX uses IF NOT EXISTS. No data is modified.

CREATE TABLE IF NOT EXISTS `apiRequests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`keyId` int NOT NULL,
	`method` varchar(8) NOT NULL,
	`path` varchar(200) NOT NULL,
	`statusCode` int NOT NULL DEFAULT 200,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `apiRequests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `appSettings` (
	`key` varchar(64) NOT NULL,
	`value` text NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `appSettings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `developerAccounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`orgName` varchar(160) NOT NULL,
	`orgType` enum('school','college','university','company','other') NOT NULL DEFAULT 'school',
	`contactName` varchar(120),
	`contactPhone` varchar(32),
	`website` varchar(255),
	`useCase` text,
	`status` enum('active','suspended') NOT NULL DEFAULT 'active',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `developerAccounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `developerAccounts_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `developerKeys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`label` varchar(120) NOT NULL,
	`publicId` varchar(48) NOT NULL,
	`secretHash` varchar(64) NOT NULL,
	`lastFour` varchar(8) NOT NULL,
	`lastUsedAt` timestamp,
	`revokedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `developerKeys_id` PRIMARY KEY(`id`),
	CONSTRAINT `developerKeys_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `developerWebhooks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`url` varchar(500) NOT NULL,
	`secret` varchar(80) NOT NULL,
	`events` text NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `developerWebhooks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `discountCodes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`kind` enum('percent','fixed') NOT NULL,
	`value` int NOT NULL,
	`appliesTo` enum('subscription','marketplace','all') NOT NULL DEFAULT 'all',
	`minSpendMwk` int NOT NULL DEFAULT 0,
	`maxUses` int,
	`maxUsesPerUser` int NOT NULL DEFAULT 1,
	`usedCount` int NOT NULL DEFAULT 0,
	`startsAt` timestamp,
	`expiresAt` timestamp,
	`active` boolean NOT NULL DEFAULT true,
	`note` varchar(255),
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `discountCodes_id` PRIMARY KEY(`id`),
	CONSTRAINT `discountCodes_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `discountRedemptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`codeId` int NOT NULL,
	`userId` int NOT NULL,
	`purpose` enum('subscription','marketplace') NOT NULL,
	`reference` varchar(128) NOT NULL,
	`amountOffMwk` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `discountRedemptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `discountRedemptions_code_reference` UNIQUE(`codeId`,`purpose`,`reference`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `emailOutbox` (
	`id` int AUTO_INCREMENT NOT NULL,
	`toEmail` varchar(320) NOT NULL,
	`subject` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
	`kind` varchar(32) NOT NULL DEFAULT 'new_item',
	`itemType` varchar(32),
	`itemId` int,
	`error` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`sentAt` timestamp,
	CONSTRAINT `emailOutbox_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `libraryEvents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`itemType` enum('paper','resource') NOT NULL,
	`itemId` int NOT NULL,
	`kind` enum('view','download') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `libraryEvents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `marketplaceListings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sellerUserId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`itemType` enum('book','pamphlet','paper','notes','other') NOT NULL,
	`description` text,
	`qualification` varchar(120),
	`form` varchar(32),
	`subject` varchar(120) NOT NULL,
	`priceMwk` int NOT NULL,
	`storageKey` varchar(512) NOT NULL,
	`coverStorageKey` varchar(512),
	`fileName` varchar(255),
	`mimeType` varchar(100) NOT NULL DEFAULT 'application/pdf',
	`rightsDeclaration` boolean NOT NULL DEFAULT false,
	`status` enum('published','unlisted','removed') NOT NULL DEFAULT 'published',
	`purchaseCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `marketplaceListings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `newsSubscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`userId` int,
	`level` enum('secondary','tertiary','all') NOT NULL DEFAULT 'all',
	`form` varchar(64),
	`program` varchar(120),
	`subjects` text,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `newsSubscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `newsSubscriptions_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`buyerUserId` int NOT NULL,
	`sellerUserId` int NOT NULL,
	`listingId` int NOT NULL,
	`amountMwk` int NOT NULL,
	`commissionMwk` int NOT NULL,
	`sellerNetMwk` int NOT NULL,
	`status` enum('paid','refunded') NOT NULL DEFAULT 'paid',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_buyer_listing` UNIQUE(`buyerUserId`,`listingId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `paperStaging` (
	`id` int AUTO_INCREMENT NOT NULL,
	`externalId` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`qualification` varchar(120) NOT NULL,
	`form` varchar(32) NOT NULL,
	`subject` varchar(120) NOT NULL,
	`year` int,
	`paperType` enum('question_paper','answer_key','marking_scheme','mock_paper','study_notes') NOT NULL,
	`description` text,
	`sourceUrl` varchar(1000),
	`sourceLabel` varchar(255),
	`storageKey` varchar(512) NOT NULL,
	`sha256` varchar(64),
	`bytes` int,
	`pages` int,
	`originalPath` varchar(512),
	`status` enum('staged','approved','rejected') NOT NULL DEFAULT 'staged',
	`paperId` int,
	`reviewedBy` int,
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `paperStaging_id` PRIMARY KEY(`id`),
	CONSTRAINT `paperStaging_externalId_unique` UNIQUE(`externalId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`purpose` enum('wallet_topup','subscription') NOT NULL,
	`plan` enum('plus','developer'),
	`amountMwk` int NOT NULL,
	`discountCodeId` int,
	`discountMwk` int NOT NULL DEFAULT 0,
	`chargeId` varchar(64) NOT NULL,
	`providerRef` varchar(64),
	`operatorRef` varchar(64),
	`phone` varchar(32),
	`status` enum('pending','success','failed') NOT NULL DEFAULT 'pending',
	`failureReason` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_chargeId_unique` UNIQUE(`chargeId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `readingProgress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`itemType` enum('paper','resource') NOT NULL,
	`itemId` int NOT NULL,
	`page` int NOT NULL DEFAULT 1,
	`totalPages` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `readingProgress_id` PRIMARY KEY(`id`),
	CONSTRAINT `readingProgress_user_item` UNIQUE(`userId`,`itemType`,`itemId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `savedAiWork` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`kind` enum('study_pack','predict_questions','scan_paper') NOT NULL,
	`title` varchar(255) NOT NULL,
	`qualification` varchar(120),
	`form` varchar(32),
	`subject` varchar(120),
	`payloadJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `savedAiWork_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `sellerProfiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`displayName` varchar(120) NOT NULL,
	`bio` varchar(500),
	`phone` varchar(32),
	`payoutOperator` varchar(64),
	`payoutPhone` varchar(32),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sellerProfiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `sellerProfiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `subscriptions` (
	`userId` int NOT NULL,
	`plan` enum('plus','developer') NOT NULL DEFAULT 'plus',
	`currentPeriodEnd` timestamp NOT NULL,
	`lastPaymentId` int,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscriptions_userId` PRIMARY KEY(`userId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `walletTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`kind` enum('topup','purchase','sale','withdrawal','withdrawal_refund','adjustment') NOT NULL,
	`amountMwk` int NOT NULL,
	`balanceAfterMwk` int NOT NULL,
	`reference` varchar(128),
	`note` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `walletTransactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `wallets` (
	`userId` int NOT NULL,
	`balanceMwk` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wallets_userId` PRIMARY KEY(`userId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `webhookDeliveries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`webhookId` int NOT NULL,
	`userId` int NOT NULL,
	`event` varchar(80) NOT NULL,
	`payloadJson` text NOT NULL,
	`status` enum('pending','delivered','failed') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`responseStatus` int,
	`lastError` varchar(500),
	`nextAttemptAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`deliveredAt` timestamp,
	CONSTRAINT `webhookDeliveries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `withdrawals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`amountMwk` int NOT NULL,
	`operatorRef` varchar(64) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`status` enum('requested','processing','paid','rejected','failed') NOT NULL DEFAULT 'requested',
	`chargeId` varchar(64),
	`providerRef` varchar(64),
	`note` varchar(255),
	`processedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `withdrawals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `educationalResources` ADD COLUMN IF NOT EXISTS `mirrorUrl` varchar(1000);
--> statement-breakpoint
ALTER TABLE `educationalResources` ADD COLUMN IF NOT EXISTS `viewCount` int DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `educationalResources` ADD COLUMN IF NOT EXISTS `downloadCount` int DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `papers` ADD COLUMN IF NOT EXISTS `mirrorUrl` varchar(1000);
--> statement-breakpoint
ALTER TABLE `papers` ADD COLUMN IF NOT EXISTS `viewCount` int DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `papers` ADD COLUMN IF NOT EXISTS `downloadCount` int DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `adsDisabled` boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `disabled` boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `apiRequests_user` ON `apiRequests` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `developerKeys_user` ON `developerKeys` (`userId`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `developerWebhooks_user` ON `developerWebhooks` (`userId`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `discountRedemptions_code_user` ON `discountRedemptions` (`codeId`,`userId`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `emailOutbox_status` ON `emailOutbox` (`status`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `marketplaceListings_seller` ON `marketplaceListings` (`sellerUserId`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `marketplaceListings_status` ON `marketplaceListings` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `newsSubscriptions_active` ON `newsSubscriptions` (`active`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `orders_seller` ON `orders` (`sellerUserId`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `payments_user` ON `payments` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `walletTransactions_user` ON `walletTransactions` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `webhookDeliveries_webhook` ON `webhookDeliveries` (`webhookId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `webhookDeliveries_status` ON `webhookDeliveries` (`status`,`nextAttemptAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `withdrawals_user` ON `withdrawals` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `withdrawals_status` ON `withdrawals` (`status`);
