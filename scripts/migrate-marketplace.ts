import "dotenv/config";
import mysql from "mysql2/promise";

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const statements = [
  `CREATE TABLE IF NOT EXISTS sellerProfiles (
    id int AUTO_INCREMENT PRIMARY KEY,
    userId int NOT NULL UNIQUE,
    displayName varchar(120) NOT NULL,
    bio varchar(500),
    phone varchar(32),
    payoutOperator varchar(64),
    payoutPhone varchar(32),
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS marketplaceListings (
    id int AUTO_INCREMENT PRIMARY KEY,
    sellerUserId int NOT NULL,
    title varchar(255) NOT NULL,
    itemType enum('book','pamphlet','paper','notes','other') NOT NULL,
    description text,
    qualification varchar(120),
    form varchar(32),
    subject varchar(120) NOT NULL,
    priceMwk int NOT NULL,
    storageKey varchar(512) NOT NULL,
    coverStorageKey varchar(512),
    fileName varchar(255),
    mimeType varchar(100) NOT NULL DEFAULT 'application/pdf',
    rightsDeclaration boolean NOT NULL DEFAULT false,
    status enum('published','unlisted','removed') NOT NULL DEFAULT 'published',
    purchaseCount int NOT NULL DEFAULT 0,
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX marketplaceListings_seller (sellerUserId),
    INDEX marketplaceListings_status (status)
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id int AUTO_INCREMENT PRIMARY KEY,
    buyerUserId int NOT NULL,
    sellerUserId int NOT NULL,
    listingId int NOT NULL,
    amountMwk int NOT NULL,
    commissionMwk int NOT NULL,
    sellerNetMwk int NOT NULL,
    status enum('paid','refunded') NOT NULL DEFAULT 'paid',
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY orders_buyer_listing (buyerUserId, listingId),
    INDEX orders_seller (sellerUserId)
  )`,
  `CREATE TABLE IF NOT EXISTS wallets (
    userId int PRIMARY KEY,
    balanceMwk int NOT NULL DEFAULT 0,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS walletTransactions (
    id int AUTO_INCREMENT PRIMARY KEY,
    userId int NOT NULL,
    kind enum('topup','purchase','sale','withdrawal','withdrawal_refund','adjustment') NOT NULL,
    amountMwk int NOT NULL,
    balanceAfterMwk int NOT NULL,
    reference varchar(128),
    note varchar(255),
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX walletTransactions_user (userId, createdAt)
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id int AUTO_INCREMENT PRIMARY KEY,
    userId int NOT NULL,
    purpose enum('wallet_topup','subscription') NOT NULL,
    amountMwk int NOT NULL,
    chargeId varchar(64) NOT NULL UNIQUE,
    providerRef varchar(64),
    operatorRef varchar(64),
    phone varchar(32),
    status enum('pending','success','failed') NOT NULL DEFAULT 'pending',
    failureReason varchar(255),
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX payments_user (userId, createdAt)
  )`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
    userId int PRIMARY KEY,
    currentPeriodEnd timestamp NOT NULL,
    lastPaymentId int,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS withdrawals (
    id int AUTO_INCREMENT PRIMARY KEY,
    userId int NOT NULL,
    amountMwk int NOT NULL,
    operatorRef varchar(64) NOT NULL,
    phone varchar(32) NOT NULL,
    status enum('requested','processing','paid','rejected','failed') NOT NULL DEFAULT 'requested',
    chargeId varchar(64),
    providerRef varchar(64),
    note varchar(255),
    processedBy int,
    createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX withdrawals_user (userId, createdAt),
    INDEX withdrawals_status (status)
  )`,
];

const url = new URL(uri);
const connection = await mysql.createConnection({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.replace(/^\//, "")),
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  connectTimeout: 15000,
});

for (const statement of statements) {
  await connection.query(statement);
  console.log(`[ok] ${/CREATE TABLE IF NOT EXISTS (\w+)/.exec(statement)?.[1]}`);
}

const [tables] = await connection.query<mysql.RowDataPacket[]>(
  "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name",
);
console.log(`Tables (${tables.length}): ${tables.map((row) => row.name).join(", ")}`);
await connection.end();
