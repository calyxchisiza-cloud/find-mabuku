CREATE TABLE IF NOT EXISTS `ratings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int DEFAULT NULL,
  `deviceId` varchar(64) NOT NULL,
  `stars` int NOT NULL,
  `message` varchar(500) DEFAULT NULL,
  `displayName` varchar(60) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ratings_device` (`deviceId`),
  UNIQUE KEY `ratings_user` (`userId`),
  KEY `ratings_created` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
