CREATE TABLE IF NOT EXISTS `libraryEvents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int DEFAULT NULL,
  `itemType` enum('paper','resource') NOT NULL,
  `itemId` int NOT NULL,
  `kind` enum('view','download') NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `libraryEvents_user_time` (`userId`,`createdAt`),
  KEY `libraryEvents_item` (`itemType`,`itemId`,`kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `readingProgress` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `itemType` enum('paper','resource') NOT NULL,
  `itemId` int NOT NULL,
  `page` int NOT NULL DEFAULT 1,
  `totalPages` int NOT NULL DEFAULT 1,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `readingProgress_user_item` (`userId`,`itemType`,`itemId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `savedAiWork` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `kind` enum('study_pack','predict_questions','scan_paper') NOT NULL,
  `title` varchar(255) NOT NULL,
  `qualification` varchar(120) DEFAULT NULL,
  `form` varchar(32) DEFAULT NULL,
  `subject` varchar(120) DEFAULT NULL,
  `payloadJson` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `savedAiWork_user_time` (`userId`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
