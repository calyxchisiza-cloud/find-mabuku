ALTER TABLE `users` ADD `avatarKey` varchar(512);
--> statement-breakpoint
CREATE TABLE `bookComments` (
  `id` int AUTO_INCREMENT NOT NULL,
  `itemType` enum('paper','resource') NOT NULL,
  `itemId` int NOT NULL,
  `userId` int,
  `deviceId` varchar(64),
  `displayName` varchar(60),
  `message` varchar(800) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `bookComments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `bookComments_item` ON `bookComments` (`itemType`,`itemId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `bookComments_user` ON `bookComments` (`userId`);
