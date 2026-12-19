CREATE TABLE `bookRatings` (
  `id` int AUTO_INCREMENT NOT NULL,
  `itemType` enum('paper','resource') NOT NULL,
  `itemId` int NOT NULL,
  `userId` int,
  `deviceId` varchar(64) NOT NULL,
  `stars` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `bookRatings_id` PRIMARY KEY(`id`),
  CONSTRAINT `bookRatings_device_item` UNIQUE(`deviceId`,`itemType`,`itemId`),
  CONSTRAINT `bookRatings_user_item` UNIQUE(`userId`,`itemType`,`itemId`)
);
--> statement-breakpoint
CREATE INDEX `bookRatings_item` ON `bookRatings` (`itemType`,`itemId`);
