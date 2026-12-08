import { Readable } from "node:stream";
import type { ServerResponse } from "node:http";
import type { Request, Response } from "express";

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
  const upstreamType = (upstream.headers.get("content-type") ?? "").toLowerCase();
  if (upstreamType.includes("text/html")) {
    console.error(`[SourceProxy] publisher returned HTML instead of a document: ${sourceUrl}`);
    await upstream.body?.cancel().catch(() => undefined);
    return false;
  }

  res.status(upstream.status === 206 ? 206 : 200);
  res.set("Content-Type", upstream.headers.get("content-type") ?? "application/octet-stream");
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
