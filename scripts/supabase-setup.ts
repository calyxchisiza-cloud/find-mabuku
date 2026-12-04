import "dotenv/config";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  ListBucketsCommand,
} from "@aws-sdk/client-s3";
import { supabaseS3Client, storageGetSignedUrl, storagePutPublic } from "../server/storage";

const client = supabaseS3Client();
const bucket = process.env.SUPABASE_S3_BUCKET;

if (!client || !bucket) {
  console.error(
    "Supabase storage is not configured. Set SUPABASE_S3_ENDPOINT, SUPABASE_S3_REGION, " +
      "SUPABASE_S3_ACCESS_KEY_ID, SUPABASE_S3_SECRET_ACCESS_KEY and SUPABASE_S3_BUCKET in .env.",
  );
  process.exit(1);
}

try {
  const buckets = await client.send(new ListBucketsCommand({}));
  const names = (buckets.Buckets ?? []).map((item) => item.Name).filter(Boolean);
  console.log(`Visible buckets: ${names.join(", ") || "(none)"}`);
} catch (err) {
  console.log(`ListBuckets was refused (${(err as Error).name}); continuing with bucket "${bucket}".`);
}

try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log(`Bucket "${bucket}" already exists.`);
} catch {
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`Created bucket "${bucket}".`);
}

const probe = Buffer.from("%PDF-1.4\n% FIND MABUKU Supabase storage smoke test\n%%EOF\n");
const stored = await storagePutPublic("_smoke/probe.pdf", probe, "application/pdf");
console.log(`Uploaded probe to ${stored.key}`);

const signed = await storageGetSignedUrl(stored.key, 300);
const response = await fetch(signed);
console.log(`Signed fetch: ${response.status} ${response.headers.get("content-type") ?? ""}`);

await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: stored.key }));
console.log("Deleted probe object.");

process.exit(response.ok ? 0 : 1);
