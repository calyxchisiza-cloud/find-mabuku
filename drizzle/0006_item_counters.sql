ALTER TABLE `papers` ADD COLUMN `viewCount` int NOT NULL DEFAULT 0;
ALTER TABLE `papers` ADD COLUMN `downloadCount` int NOT NULL DEFAULT 0;
ALTER TABLE `educationalResources` ADD COLUMN `viewCount` int NOT NULL DEFAULT 0;
ALTER TABLE `educationalResources` ADD COLUMN `downloadCount` int NOT NULL DEFAULT 0;
