ALTER TABLE `educationalResources`
  ADD COLUMN `catalogAccess` ENUM('public','plus_search') NOT NULL DEFAULT 'public';
--> statement-breakpoint
UPDATE `educationalResources`
SET `catalogAccess` = 'plus_search'
WHERE
  `title` LIKE '%Excel and Succeed%'
  OR `title` LIKE '%Excel & Succeed%'
  OR `title` LIKE 'Arise %'
  OR `title` LIKE 'Arise in%'
  OR `title` LIKE 'Arise with%';
