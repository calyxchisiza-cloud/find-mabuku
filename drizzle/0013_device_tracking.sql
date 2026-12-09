ALTER TABLE `libraryEvents`
  ADD COLUMN IF NOT EXISTS `deviceId` varchar(64) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `ip` varchar(64) DEFAULT NULL;
CREATE INDEX IF NOT EXISTS `libraryEvents_user_time` ON `libraryEvents` (`userId`,`createdAt`);
CREATE INDEX IF NOT EXISTS `libraryEvents_device` ON `libraryEvents` (`deviceId`,`createdAt`);

CREATE TABLE IF NOT EXISTS `userDevices` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `deviceId` varchar(64) NOT NULL,
  `label` varchar(160) DEFAULT NULL,
  `deviceType` varchar(24) DEFAULT NULL,
  `browser` varchar(40) DEFAULT NULL,
  `os` varchar(40) DEFAULT NULL,
  `firstIp` varchar(64) DEFAULT NULL,
  `lastIp` varchar(64) DEFAULT NULL,
  `eventCount` int NOT NULL DEFAULT 0,
  `firstSeen` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `lastSeen` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `userDevices_user_device` (`userId`,`deviceId`),
  KEY `userDevices_last` (`lastSeen`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `accessBlocks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `kind` enum('user','device','ip') NOT NULL,
  `value` varchar(64) NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `createdBy` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `accessBlocks_kind_value` (`kind`,`value`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
