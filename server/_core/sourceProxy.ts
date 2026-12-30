import { Readable } from "node:stream";
import type { ServerResponse } from "node:http";
import type { Request, Response } from "express";

const DOCUMENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const OPAQUE_TYPES = new Set(["application/octet-stream", "binary/octet-stream", "application/x-download", "application/force-download"]);

/**
 * The Content-Type to serve a library file with on our own origin, or null to
 * refuse it. Anything that a browser could run as a page (HTML, SVG, XML,
 * JavaScript) is refused, so a malicious file can never execute script on
 * findmabuku.online. Generic binary types are passed on as octet-stream.
 */
export function safeDocumentType(raw: string | null | undefined): string | null {
  const base = (raw ?? "").split(";")[0].trim().toLowerCase();
  if (DOCUMENT_TYPES.has(base)) return base;
  if (!base || OPAQUE_TYPES.has(base)) return "application/octet-stream";
  return null;
}

/**
 * Stream a document from its official publisher URL through our own origin.
 * Used when the storage bucket refuses a download (Backblaze's free daily
 * Class B cap is the usual culprit) and in-app readers must keep working.
 * Range headers are forwarded so PDF viewers still load page by page.
 */
export async function proxySourceDocument(
  req: Request,
  res: Response,
  sourceUrl: string,
  cacheControl = "public, max-age=600",
): Promise<boolean> {
  if (!/^https?:\/\//i.test(sourceUrl)) return false;
  const method = req.method === "HEAD" ? "HEAD" : "GET";
  const range = req.headers.range;
  let upstream: globalThis.Response;
  try {
    upstream = await fetch(sourceUrl, {
      method,
      redirect: "follow",
      headers: range ? { Range: range } : undefined,
    });
  } catch (error) {
    console.error("[SourceProxy] publisher fetch failed:", error);
    return false;
  }
  if (!upstream.ok && upstream.status !== 206) {
    console.error(`[SourceProxy] publisher responded ${upstream.status}`);
    return false;
  }

  // Some catalogue sources serve a library web page, not the file itself.
  // Handing that HTML to a PDF viewer shows a broken reader, so let the caller
  // report the real problem instead.
  // Anything a browser could run as a page (HTML, SVG, XML, scripts) is
  // refused too, because it would run with findmabuku.online's privileges.
  const servedType = safeDocumentType(upstream.headers.get("content-type"));
  if (!servedType) {
    console.error(`[SourceProxy] publisher returned ${upstream.headers.get("content-type")} instead of a document: ${sourceUrl}`);
    await upstream.body?.cancel().catch(() => undefined);
    return false;
  }

  res.status(upstream.status === 206 ? 206 : 200);
  res.set("Content-Type", servedType);
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Accept-Ranges", upstream.headers.get("accept-ranges") ?? "bytes");
  res.set("Cache-Control", cacheControl);
  if (cacheControl.startsWith("public")) res.set("CDN-Cache-Control", cacheControl);
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
  res.set("Content-Disposition", "inline");
  const length = upstream.headers.get("content-length");
  if (length) res.set("Content-Length", length);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) res.set("Content-Range", contentRange);

  if (method === "HEAD" || !upstream.body) {
    res.end();
    return true;
  }

  const out = res as unknown as ServerResponse;
  Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0])
    .on("error", (error) => {
      console.error("[SourceProxy] stream failed:", error);
      out.destroy(error);
    })
    .pipe(out);
  return true;
}
