CREATE TABLE IF NOT EXISTS `trackedDevices` (
  `id` int NOT NULL AUTO_INCREMENT,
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
  UNIQUE KEY `trackedDevices_device` (`deviceId`),
  KEY `trackedDevices_last` (`lastSeen`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
