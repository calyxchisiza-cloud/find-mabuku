import "dotenv/config";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { r2Client, storageGetSignedUrl, storagePutPublic } from "../server/storage";

const client = r2Client();
const bucket = process.env.R2_BUCKET;

if (!client || !bucket) {
  console.error("R2 is not configured. Set R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET in .env.");
  process.exit(1);
}

try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log(`Bucket "${bucket}" already exists.`);
} catch {
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`Created bucket "${bucket}".`);
}

const probe = Buffer.from("%PDF-1.4\n% FIND MABUKU storage smoke test\n%%EOF\n");
const stored = await storagePutPublic("_smoke/probe.pdf", probe, "application/pdf");
console.log(`Uploaded probe to ${stored.key}`);

const signed = await storageGetSignedUrl(stored.key, 300);
const response = await fetch(signed);
console.log(`Signed fetch: ${response.status} ${response.headers.get("content-type") ?? ""}`);

await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: stored.key }));
console.log("Deleted probe object.");

process.exit(response.ok ? 0 : 1);
