import { bigint, boolean, index, int, mysqlEnum, mysqlTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  adsDisabled: boolean("adsDisabled").default(false).notNull(),
  disabled: boolean("disabled").default(false).notNull(),
  avatarKey: varchar("avatarKey", { length: 512 }),
  bio: varchar("bio", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const papers = mysqlTable("papers", {  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  qualification: varchar("qualification", { length: 120 }).notNull(),
  form: varchar("form", { length: 32 }).notNull(),
  subject: varchar("subject", { length: 120 }).notNull(),
  year: int("year"),
  paperType: mysqlEnum("paperType", ["question_paper", "answer_key", "marking_scheme", "mock_paper", "study_notes"]).notNull(),
  description: text("description"),
  sourceUrl: varchar("sourceUrl", { length: 1000 }),
  sourceLabel: varchar("sourceLabel", { length: 255 }),
  storageKey: varchar("storageKey", { length: 512 }),
  mirrorUrl: varchar("mirrorUrl", { length: 1000 }),
  rightsStatus: mysqlEnum("rightsStatus", ["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]).default("link_only").notNull(),
  status: mysqlEnum("status", ["draft", "published", "pending", "rejected"]).default("draft").notNull(),
  pageCount: int("pageCount"),
  viewCount: int("viewCount").default(0).notNull(),
  downloadCount: int("downloadCount").default(0).notNull(),
  uploaderUserId: int("uploaderUserId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// Private holding area for documents whose redistribution rights are not yet
// confirmed. Files live under storage keys starting "private/" and are never
// served by any public route; only an explicit admin approval publishes a
// hosted copy. Existing catalogue rows are left untouched while staged.
export const paperStaging = mysqlTable("paperStaging", {
  id: int("id").autoincrement().primaryKey(),
  externalId: varchar("externalId", { length: 64 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  qualification: varchar("qualification", { length: 120 }).notNull(),
  form: varchar("form", { length: 32 }).notNull(),
  subject: varchar("subject", { length: 120 }).notNull(),
  year: int("year"),
  paperType: mysqlEnum("paperType", ["question_paper", "answer_key", "marking_scheme", "mock_paper", "study_notes"]).notNull(),
  description: text("description"),
  sourceUrl: varchar("sourceUrl", { length: 1000 }),
  sourceLabel: varchar("sourceLabel", { length: 255 }),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  sha256: varchar("sha256", { length: 64 }),
  bytes: int("bytes"),
  pages: int("pages"),
  originalPath: varchar("originalPath", { length: 512 }),
  status: mysqlEnum("status", ["staged", "approved", "rejected"]).default("staged").notNull(),
  paperId: int("paperId"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const educationalResources = mysqlTable("educationalResources", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  resourceType: mysqlEnum("resourceType", ["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]).notNull(),
  curriculum: varchar("curriculum", { length: 120 }).default("Malawi curriculum").notNull(),
  qualification: varchar("qualification", { length: 120 }),
  form: varchar("form", { length: 32 }).notNull(),
  subject: varchar("subject", { length: 120 }).notNull(),
  publisher: varchar("publisher", { length: 255 }),
  year: int("year"),
  description: text("description"),
  sourceUrl: varchar("sourceUrl", { length: 1000 }),
  sourceLabel: varchar("sourceLabel", { length: 255 }),
  storageKey: varchar("storageKey", { length: 512 }),
  mirrorUrl: varchar("mirrorUrl", { length: 1000 }),
  rightsStatus: mysqlEnum("rightsStatus", ["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]).default("link_only").notNull(),
  status: mysqlEnum("status", ["draft", "published", "pending", "rejected"]).default("draft").notNull(),
  /** public = everyone; plus_search = Mabuku Plus only, and only when searching */
  catalogAccess: mysqlEnum("catalogAccess", ["public", "plus_search"]).default("public").notNull(),
  viewCount: int("viewCount").default(0).notNull(),
  downloadCount: int("downloadCount").default(0).notNull(),
  uploaderUserId: int("uploaderUserId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const savedItems = mysqlTable("savedItems", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  itemType: mysqlEnum("itemType", ["paper", "resource"]).notNull(),
  itemId: int("itemId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [uniqueIndex("savedItems_user_item").on(table.userId, table.itemType, table.itemId)]);

export const resourceSubmissions = mysqlTable("resourceSubmissions", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  resourceType: mysqlEnum("resourceType", ["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]).notNull(),
  curriculum: varchar("curriculum", { length: 120 }).default("Malawi curriculum").notNull(),
  qualification: varchar("qualification", { length: 120 }),
  form: varchar("form", { length: 32 }).notNull(),
  subject: varchar("subject", { length: 120 }).notNull(),
  publisher: varchar("publisher", { length: 255 }),
  year: int("year"),
  description: text("description"),
  sourceUrl: varchar("sourceUrl", { length: 1000 }),
  storageKey: varchar("storageKey", { length: 512 }),
  submitterLabel: varchar("submitterLabel", { length: 120 }).default("Community member").notNull(),
  uploaderUserId: int("uploaderUserId"),
  /** Null or 0 = free catalogue. 500–200000 = sell after moderation. */
  priceMwk: int("priceMwk"),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  moderationNote: text("moderationNote"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  publishedResourceId: int("publishedResourceId"),
  listingId: int("listingId"),
  /** Optional author named by the uploader; the automatic check confirms it appears in the book. */
  author: varchar("author", { length: 255 }),
  /** Automatic book check (book-review-engine). Null = not checked (older uploads, links, images). */
  autoReviewStatus: mysqlEnum("autoReviewStatus", ["queued", "validating", "approved", "rejected", "needs_review"]),
  autoReviewId: varchar("autoReviewId", { length: 64 }),
  /** JSON array of the engine's checks: { id, label, status, message }. */
  autoReviewChecks: text("autoReviewChecks"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const paperSubmissions = mysqlTable("paperSubmissions", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  qualification: varchar("qualification", { length: 120 }).notNull(),
  form: varchar("form", { length: 32 }).notNull(),
  subject: varchar("subject", { length: 120 }).notNull(),
  year: int("year").notNull(),
  paperType: mysqlEnum("paperType", ["question_paper", "answer_key", "marking_scheme", "mock_paper", "study_notes"]).notNull(),
  sourceUrl: varchar("sourceUrl", { length: 1000 }),
  storageKey: varchar("storageKey", { length: 512 }),
  note: text("note"),
  submitterLabel: varchar("submitterLabel", { length: 120 }).default("Anonymous learner").notNull(),
  uploaderUserId: int("uploaderUserId"),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  moderationNote: text("moderationNote"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const libraryEvents = mysqlTable("libraryEvents", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  itemType: mysqlEnum("itemType", ["paper", "resource"]).notNull(),
  itemId: int("itemId").notNull(),
  kind: mysqlEnum("kind", ["view", "download"]).notNull(),
  deviceId: varchar("deviceId", { length: 64 }),
  ip: varchar("ip", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("libraryEvents_user_time").on(table.userId, table.createdAt), index("libraryEvents_device").on(table.deviceId, table.createdAt)]);

// One row per browser/device that has signed in. deviceId is a random UUID the
// browser keeps in localStorage, so the same person on a phone and a laptop shows
// as two devices. The label/type fields are derived from the user agent on the
// server; no values are trusted from the client.
export const userDevices = mysqlTable("userDevices", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  deviceId: varchar("deviceId", { length: 64 }).notNull(),
  label: varchar("label", { length: 160 }),
  deviceType: varchar("deviceType", { length: 24 }),
  browser: varchar("browser", { length: 40 }),
  os: varchar("os", { length: 40 }),
  firstIp: varchar("firstIp", { length: 64 }),
  lastIp: varchar("lastIp", { length: 64 }),
  eventCount: int("eventCount").default(0).notNull(),
  firstSeen: timestamp("firstSeen").defaultNow().notNull(),
  lastSeen: timestamp("lastSeen").defaultNow().notNull(),
}, (table) => [uniqueIndex("userDevices_user_device").on(table.userId, table.deviceId), index("userDevices_last").on(table.lastSeen)]);

// Manual blocks. kind=user needs the users.id as value, kind=device the device
// UUID, kind=ip the exact client IP. Enforced on authenticated requests and on
// library file reads; cached in memory for a minute so a block takes effect fast.
export const accessBlocks = mysqlTable("accessBlocks", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["user", "device", "ip"]).notNull(),
  value: varchar("value", { length: 64 }).notNull(),
  reason: varchar("reason", { length: 255 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [uniqueIndex("accessBlocks_kind_value").on(table.kind, table.value)]);

// Every browser that has touched the site, signed in or not. This is what the
// admin device page lists; accounts are attached from userDevices, so a guest
// device (no account) still shows up with its reading and download activity.
export const trackedDevices = mysqlTable("trackedDevices", {
  id: int("id").autoincrement().primaryKey(),
  deviceId: varchar("deviceId", { length: 64 }).notNull(),
  label: varchar("label", { length: 160 }),
  deviceType: varchar("deviceType", { length: 24 }),
  browser: varchar("browser", { length: 40 }),
  os: varchar("os", { length: 40 }),
  firstIp: varchar("firstIp", { length: 64 }),
  lastIp: varchar("lastIp", { length: 64 }),
  eventCount: int("eventCount").default(0).notNull(),
  firstSeen: timestamp("firstSeen").defaultNow().notNull(),
  lastSeen: timestamp("lastSeen").defaultNow().notNull(),
}, (table) => [uniqueIndex("trackedDevices_device").on(table.deviceId), index("trackedDevices_last").on(table.lastSeen)]);

// One rating per device and one per account. deviceId is the random browser id,
// userId is filled for signed-in raters; MySQL unique keys allow many NULL
// userIds, so guests are constrained by device only. displayName is what the
// rater chose to publish; emails are never shown publicly.
export const ratings = mysqlTable("ratings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  deviceId: varchar("deviceId", { length: 64 }).notNull(),
  stars: int("stars").notNull(),
  message: varchar("message", { length: 500 }),
  displayName: varchar("displayName", { length: 60 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [uniqueIndex("ratings_device").on(table.deviceId), uniqueIndex("ratings_user").on(table.userId), index("ratings_created").on(table.createdAt)]);

export const bookComments = mysqlTable("bookComments", {
  id: int("id").autoincrement().primaryKey(),
  itemType: mysqlEnum("itemType", ["paper", "resource"]).notNull(),
  itemId: int("itemId").notNull(),
  userId: int("userId"),
  deviceId: varchar("deviceId", { length: 64 }),
  displayName: varchar("displayName", { length: 60 }),
  message: varchar("message", { length: 800 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("bookComments_item").on(table.itemType, table.itemId, table.createdAt), index("bookComments_user").on(table.userId)]);

export const bookRatings = mysqlTable("bookRatings", {
  id: int("id").autoincrement().primaryKey(),
  itemType: mysqlEnum("itemType", ["paper", "resource"]).notNull(),
  itemId: int("itemId").notNull(),
  userId: int("userId"),
  deviceId: varchar("deviceId", { length: 64 }).notNull(),
  stars: int("stars").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("bookRatings_device_item").on(table.deviceId, table.itemType, table.itemId),
  uniqueIndex("bookRatings_user_item").on(table.userId, table.itemType, table.itemId),
  index("bookRatings_item").on(table.itemType, table.itemId),
]);

export const readingProgress = mysqlTable("readingProgress", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  itemType: mysqlEnum("itemType", ["paper", "resource"]).notNull(),
  itemId: int("itemId").notNull(),
  page: int("page").default(1).notNull(),
  totalPages: int("totalPages").default(1).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [uniqueIndex("readingProgress_user_item").on(table.userId, table.itemType, table.itemId)]);

export const savedAiWork = mysqlTable("savedAiWork", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  kind: mysqlEnum("kind", ["study_pack", "predict_questions", "scan_paper"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  qualification: varchar("qualification", { length: 120 }),
  form: varchar("form", { length: 32 }),
  subject: varchar("subject", { length: 120 }),
  payloadJson: text("payloadJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const aiRuns = mysqlTable("aiRuns", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["study_pack", "scan_paper", "predict_questions"]).notNull(),
  subject: varchar("subject", { length: 120 }),
  form: varchar("form", { length: 32 }),
  inputSummary: text("inputSummary"),
  resultJson: text("resultJson"),
  status: mysqlEnum("status", ["completed", "failed"]).default("completed").notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const sellerProfiles = mysqlTable("sellerProfiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  displayName: varchar("displayName", { length: 120 }).notNull(),
  bio: varchar("bio", { length: 500 }),
  phone: varchar("phone", { length: 32 }),
  payoutOperator: varchar("payoutOperator", { length: 64 }),
  payoutPhone: varchar("payoutPhone", { length: 32 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const marketplaceListings = mysqlTable("marketplaceListings", {
  id: int("id").autoincrement().primaryKey(),
  sellerUserId: int("sellerUserId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  itemType: mysqlEnum("itemType", ["book", "pamphlet", "paper", "notes", "other"]).notNull(),
  description: text("description"),
  qualification: varchar("qualification", { length: 120 }),
  form: varchar("form", { length: 32 }),
  subject: varchar("subject", { length: 120 }).notNull(),
  priceMwk: int("priceMwk").notNull(),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  coverStorageKey: varchar("coverStorageKey", { length: 512 }),
  fileName: varchar("fileName", { length: 255 }),
  mimeType: varchar("mimeType", { length: 100 }).notNull().default("application/pdf"),
  rightsDeclaration: boolean("rightsDeclaration").notNull().default(false),
  status: mysqlEnum("status", ["published", "unlisted", "removed"]).notNull().default("published"),
  purchaseCount: int("purchaseCount").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("marketplaceListings_seller").on(table.sellerUserId), index("marketplaceListings_status").on(table.status)]);

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  buyerUserId: int("buyerUserId").notNull(),
  sellerUserId: int("sellerUserId").notNull(),
  listingId: int("listingId").notNull(),
  amountMwk: int("amountMwk").notNull(),
  commissionMwk: int("commissionMwk").notNull(),
  sellerNetMwk: int("sellerNetMwk").notNull(),
  status: mysqlEnum("status", ["paid", "refunded"]).notNull().default("paid"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [uniqueIndex("orders_buyer_listing").on(table.buyerUserId, table.listingId), index("orders_seller").on(table.sellerUserId)]);

export const wallets = mysqlTable("wallets", {
  userId: int("userId").primaryKey(),
  balanceMwk: int("balanceMwk").notNull().default(0),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const walletTransactions = mysqlTable("walletTransactions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  kind: mysqlEnum("kind", ["topup", "purchase", "sale", "withdrawal", "withdrawal_refund", "adjustment"]).notNull(),
  amountMwk: int("amountMwk").notNull(),
  balanceAfterMwk: int("balanceAfterMwk").notNull(),
  reference: varchar("reference", { length: 128 }),
  note: varchar("note", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("walletTransactions_user").on(table.userId, table.createdAt)]);

export const payments = mysqlTable("payments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  purpose: mysqlEnum("purpose", ["wallet_topup", "subscription", "support"]).notNull(),
  plan: mysqlEnum("plan", ["plus", "developer"]),
  amountMwk: int("amountMwk").notNull(),
  discountCodeId: int("discountCodeId"),
  discountMwk: int("discountMwk").default(0).notNull(),
  chargeId: varchar("chargeId", { length: 64 }).notNull().unique(),
  providerRef: varchar("providerRef", { length: 64 }),
  operatorRef: varchar("operatorRef", { length: 64 }),
  phone: varchar("phone", { length: 32 }),
  note: varchar("note", { length: 320 }),
  status: mysqlEnum("status", ["pending", "success", "failed"]).notNull().default("pending"),
  failureReason: varchar("failureReason", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("payments_user").on(table.userId, table.createdAt)]);

export const subscriptions = mysqlTable("subscriptions", {
  userId: int("userId").primaryKey(),
  plan: mysqlEnum("plan", ["plus", "developer"]).default("plus").notNull(),
  currentPeriodEnd: timestamp("currentPeriodEnd").notNull(),
  lastPaymentId: int("lastPaymentId"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const discountCodes = mysqlTable("discountCodes", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  kind: mysqlEnum("kind", ["percent", "fixed"]).notNull(),
  value: int("value").notNull(),
  appliesTo: mysqlEnum("appliesTo", ["subscription", "marketplace", "all"]).default("all").notNull(),
  minSpendMwk: int("minSpendMwk").default(0).notNull(),
  maxUses: int("maxUses"),
  maxUsesPerUser: int("maxUsesPerUser").default(1).notNull(),
  usedCount: int("usedCount").default(0).notNull(),
  startsAt: timestamp("startsAt"),
  expiresAt: timestamp("expiresAt"),
  active: boolean("active").default(true).notNull(),
  note: varchar("note", { length: 255 }),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const discountRedemptions = mysqlTable("discountRedemptions", {
  id: int("id").autoincrement().primaryKey(),
  codeId: int("codeId").notNull(),
  userId: int("userId").notNull(),
  purpose: mysqlEnum("purpose", ["subscription", "marketplace"]).notNull(),
  reference: varchar("reference", { length: 128 }).notNull(),
  amountOffMwk: int("amountOffMwk").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("discountRedemptions_code_reference").on(table.codeId, table.purpose, table.reference),
  index("discountRedemptions_code_user").on(table.codeId, table.userId),
]);

export const developerAccounts = mysqlTable("developerAccounts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  orgName: varchar("orgName", { length: 160 }).notNull(),
  orgType: mysqlEnum("orgType", ["school", "college", "university", "company", "other"]).default("school").notNull(),
  contactName: varchar("contactName", { length: 120 }),
  contactPhone: varchar("contactPhone", { length: 32 }),
  website: varchar("website", { length: 255 }),
  useCase: text("useCase"),
  status: mysqlEnum("status", ["active", "suspended"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const developerKeys = mysqlTable("developerKeys", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  label: varchar("label", { length: 120 }).notNull(),
  publicId: varchar("publicId", { length: 48 }).notNull().unique(),
  secretHash: varchar("secretHash", { length: 64 }).notNull(),
  lastFour: varchar("lastFour", { length: 8 }).notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
  revokedAt: timestamp("revokedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("developerKeys_user").on(table.userId)]);

export const developerWebhooks = mysqlTable("developerWebhooks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  url: varchar("url", { length: 500 }).notNull(),
  secret: varchar("secret", { length: 80 }).notNull(),
  events: text("events").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("developerWebhooks_user").on(table.userId)]);

export const webhookDeliveries = mysqlTable("webhookDeliveries", {
  id: int("id").autoincrement().primaryKey(),
  webhookId: int("webhookId").notNull(),
  userId: int("userId").notNull(),
  event: varchar("event", { length: 80 }).notNull(),
  payloadJson: text("payloadJson").notNull(),
  status: mysqlEnum("status", ["pending", "delivered", "failed"]).default("pending").notNull(),
  attempts: int("attempts").default(0).notNull(),
  responseStatus: int("responseStatus"),
  lastError: varchar("lastError", { length: 500 }),
  nextAttemptAt: timestamp("nextAttemptAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  deliveredAt: timestamp("deliveredAt"),
}, (table) => [index("webhookDeliveries_webhook").on(table.webhookId, table.createdAt), index("webhookDeliveries_status").on(table.status, table.nextAttemptAt)]);

export const apiRequests = mysqlTable("apiRequests", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  keyId: int("keyId").notNull(),
  method: varchar("method", { length: 8 }).notNull(),
  path: varchar("path", { length: 200 }).notNull(),
  statusCode: int("statusCode").default(200).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("apiRequests_user").on(table.userId, table.createdAt)]);

export const withdrawals = mysqlTable("withdrawals", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  amountMwk: int("amountMwk").notNull(),
  operatorRef: varchar("operatorRef", { length: 64 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  status: mysqlEnum("status", ["requested", "processing", "paid", "rejected", "failed"]).notNull().default("requested"),
  chargeId: varchar("chargeId", { length: 64 }),
  providerRef: varchar("providerRef", { length: 64 }),
  note: varchar("note", { length: 255 }),
  processedBy: int("processedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("withdrawals_user").on(table.userId, table.createdAt), index("withdrawals_status").on(table.status)]);

export const appSettings = mysqlTable("appSettings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const newsSubscriptions = mysqlTable("newsSubscriptions", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  userId: int("userId"),
  level: mysqlEnum("level", ["secondary", "tertiary", "all"]).default("all").notNull(),
  form: varchar("form", { length: 64 }),
  program: varchar("program", { length: 120 }),
  subjects: text("subjects"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("newsSubscriptions_active").on(table.active)]);

export const emailOutbox = mysqlTable("emailOutbox", {
  id: int("id").autoincrement().primaryKey(),
  toEmail: varchar("toEmail", { length: 320 }).notNull(),
  subject: varchar("subject", { length: 255 }).notNull(),
  body: text("body").notNull(),
  status: mysqlEnum("status", ["pending", "sent", "failed"]).default("pending").notNull(),
  kind: varchar("kind", { length: 32 }).default("new_item").notNull(),
  itemType: varchar("itemType", { length: 32 }),
  itemId: int("itemId"),
  error: varchar("error", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  sentAt: timestamp("sentAt"),
}, (table) => [index("emailOutbox_status").on(table.status, table.createdAt)]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Paper = typeof papers.$inferSelect;
export type InsertPaper = typeof papers.$inferInsert;
export type PaperStaging = typeof paperStaging.$inferSelect;
export type InsertPaperStaging = typeof paperStaging.$inferInsert;
export type EducationalResource = typeof educationalResources.$inferSelect;
export type InsertEducationalResource = typeof educationalResources.$inferInsert;
export type PaperSubmission = typeof paperSubmissions.$inferSelect;
export type InsertPaperSubmission = typeof paperSubmissions.$inferInsert;
export type SavedItem = typeof savedItems.$inferSelect;
export type InsertSavedItem = typeof savedItems.$inferInsert;
export type ResourceSubmission = typeof resourceSubmissions.$inferSelect;
export type InsertResourceSubmission = typeof resourceSubmissions.$inferInsert;
export type AiRun = typeof aiRuns.$inferSelect;
export type InsertAiRun = typeof aiRuns.$inferInsert;
export type LibraryEvent = typeof libraryEvents.$inferSelect;
export type UserDevice = typeof userDevices.$inferSelect;
export type InsertUserDevice = typeof userDevices.$inferInsert;
export type AccessBlock = typeof accessBlocks.$inferSelect;
export type TrackedDevice = typeof trackedDevices.$inferSelect;
export type Rating = typeof ratings.$inferSelect;
export type InsertRating = typeof ratings.$inferInsert;
export type ReadingProgress = typeof readingProgress.$inferSelect;
/** Fixed-window request counters shared by every server instance (see server/_core/rateLimit.ts). */
export const rateLimitHits = mysqlTable("rateLimitHits", {
  bucketKey: varchar("bucketKey", { length: 191 }).notNull(),
  windowStart: bigint("windowStart", { mode: "number" }).notNull(),
  hits: int("hits").notNull().default(1),
  expiresAt: bigint("expiresAt", { mode: "number" }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.bucketKey, table.windowStart] }),
  index("rateLimitHits_expiresAt_idx").on(table.expiresAt),
]);

export type SavedAiWork = typeof savedAiWork.$inferSelect;
export type InsertSavedAiWork = typeof savedAiWork.$inferInsert;
export type SellerProfile = typeof sellerProfiles.$inferSelect;
export type MarketplaceListing = typeof marketplaceListings.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type WalletTransaction = typeof walletTransactions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type Withdrawal = typeof withdrawals.$inferSelect;
export type NewsSubscription = typeof newsSubscriptions.$inferSelect;
export type EmailOutboxItem = typeof emailOutbox.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;
export type InsertDiscountCode = typeof discountCodes.$inferInsert;
export type DiscountRedemption = typeof discountRedemptions.$inferSelect;
export type DeveloperAccount = typeof developerAccounts.$inferSelect;
export type DeveloperKey = typeof developerKeys.$inferSelect;
export type DeveloperWebhook = typeof developerWebhooks.$inferSelect;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type ApiRequest = typeof apiRequests.$inferSelect;
