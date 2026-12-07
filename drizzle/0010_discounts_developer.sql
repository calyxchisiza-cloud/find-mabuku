CREATE TABLE IF NOT EXISTS `discountCodes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(32) NOT NULL,
  `kind` enum('percent','fixed') NOT NULL,
  `value` int NOT NULL,
  `appliesTo` enum('subscription','marketplace','all') NOT NULL DEFAULT 'all',
  `minSpendMwk` int NOT NULL DEFAULT 0,
  `maxUses` int DEFAULT NULL,
  `maxUsesPerUser` int NOT NULL DEFAULT 1,
  `usedCount` int NOT NULL DEFAULT 0,
  `startsAt` timestamp NULL DEFAULT NULL,
  `expiresAt` timestamp NULL DEFAULT NULL,
  `active` boolean NOT NULL DEFAULT true,
  `note` varchar(255) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `discountCodes_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `discountRedemptions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `codeId` int NOT NULL,
  `userId` int NOT NULL,
  `purpose` enum('subscription','marketplace') NOT NULL,
  `reference` varchar(128) NOT NULL,
  `amountOffMwk` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `discountRedemptions_code_reference` (`codeId`,`purpose`,`reference`),
  KEY `discountRedemptions_code_user` (`codeId`,`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `developerAccounts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `orgName` varchar(160) NOT NULL,
  `orgType` enum('school','college','university','company','other') NOT NULL DEFAULT 'school',
  `contactName` varchar(120) DEFAULT NULL,
  `contactPhone` varchar(32) DEFAULT NULL,
  `website` varchar(255) DEFAULT NULL,
  `useCase` text DEFAULT NULL,
  `status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `developerAccounts_userId_unique` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `developerKeys` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `label` varchar(120) NOT NULL,
  `publicId` varchar(48) NOT NULL,
  `secretHash` varchar(64) NOT NULL,
  `lastFour` varchar(8) NOT NULL,
  `lastUsedAt` timestamp NULL DEFAULT NULL,
  `revokedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `developerKeys_publicId_unique` (`publicId`),
  KEY `developerKeys_user` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `developerWebhooks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `url` varchar(500) NOT NULL,
  `secret` varchar(80) NOT NULL,
  `events` text NOT NULL,
  `active` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `developerWebhooks_user` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `webhookDeliveries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `webhookId` int NOT NULL,
  `userId` int NOT NULL,
  `event` varchar(80) NOT NULL,
  `payloadJson` text NOT NULL,
  `status` enum('pending','delivered','failed') NOT NULL DEFAULT 'pending',
  `attempts` int NOT NULL DEFAULT 0,
  `responseStatus` int DEFAULT NULL,
  `lastError` varchar(500) DEFAULT NULL,
  `nextAttemptAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deliveredAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `webhookDeliveries_webhook` (`webhookId`,`createdAt`),
  KEY `webhookDeliveries_status` (`status`,`nextAttemptAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `apiRequests` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `keyId` int NOT NULL,
  `method` varchar(8) NOT NULL,
  `path` varchar(200) NOT NULL,
  `statusCode` int NOT NULL DEFAULT 200,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `apiRequests_user` (`userId`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
