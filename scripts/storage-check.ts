import "dotenv/config";
import { orderedBackends, backendUsage } from "../server/storage.js";
for (const backend of orderedBackends()) {
  try {
    const usage = await backendUsage(backend, true);
    console.log(`${backend.name}: ${(usage.bytes / 1048576).toFixed(1)} MB used, ${usage.objects} objects, limit ${(backend.limitBytes / 1048576).toFixed(0)} MB, max object ${backend.maxObjectBytes === Infinity ? "unlimited" : (backend.maxObjectBytes / 1048576).toFixed(0) + " MB"}`);
  } catch (error) {
    console.log(`${backend.name}: usage check failed — ${error instanceof Error ? error.message : error}`);
  }
}
process.exit(0);
