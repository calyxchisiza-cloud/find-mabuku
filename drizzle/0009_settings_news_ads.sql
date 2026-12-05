CREATE TABLE IF NOT EXISTS `appSettings` (
  `key` varchar(64) NOT NULL,
  `value` text NOT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `newsSubscriptions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(320) NOT NULL,
  `userId` int DEFAULT NULL,
  `level` enum('secondary','tertiary','all') NOT NULL DEFAULT 'all',
  `form` varchar(64) DEFAULT NULL,
  `program` varchar(120) DEFAULT NULL,
  `subjects` text DEFAULT NULL,
  `active` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `newsSubscriptions_email_unique` (`email`),
  KEY `newsSubscriptions_active` (`active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `emailOutbox` (
  `id` int NOT NULL AUTO_INCREMENT,
  `toEmail` varchar(320) NOT NULL,
  `subject` varchar(255) NOT NULL,
  `body` text NOT NULL,
  `status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
  `kind` varchar(32) NOT NULL DEFAULT 'new_item',
  `itemType` varchar(32) DEFAULT NULL,
  `itemId` int DEFAULT NULL,
  `error` varchar(500) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sentAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `emailOutbox_status` (`status`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
