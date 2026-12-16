CREATE TABLE IF NOT EXISTS `rateLimitHits` (
  `bucketKey` varchar(191) NOT NULL,
  `windowStart` bigint NOT NULL,
  `hits` int NOT NULL DEFAULT 1,
  `expiresAt` bigint NOT NULL,
  CONSTRAINT `rateLimitHits_bucketKey_windowStart_pk` PRIMARY KEY(`bucketKey`,`windowStart`)
);
--> statement-breakpoint
CREATE INDEX `rateLimitHits_expiresAt_idx` ON `rateLimitHits` (`expiresAt`);
