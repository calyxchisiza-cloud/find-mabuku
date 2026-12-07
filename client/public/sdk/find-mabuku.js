/**
 * Find Mabuku API client — dependency-free ESM.
 * Works on Node 18+, Bun, Deno and modern browsers.
 *
 *   import { createMabukuClient } from "./find-mabuku.js";
 *
 *   const mabuku = createMabukuClient({ key: process.env.MABUKU_KEY });
 *   const { items } = await mabuku.catalog({ type: "resources", form: "Form 3" });
 *   const url = mabuku.fileUrl("resource", items[0].id); // add your key as a header to download
 *
 * Docs: https://find-mabuku.vercel.app/developers
 */

const DEFAULT_BASE_URL = "https://find-mabuku.vercel.app/api/v1";

export class MabukuError extends Error {
  constructor(message, status, code, body) {
    super(message);
    this.name = "MabukuError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(name, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function createMabukuClient({ key, baseUrl = DEFAULT_BASE_URL, timeoutMs = 30000, fetch: fetchImpl } = {}) {
  if (!key) throw new Error("createMabukuClient needs a secret key (fm_sk_...).");
  const doFetch = fetchImpl ?? globalThis.fetch;
  if (typeof doFetch !== "function") throw new Error("No fetch available. Pass { fetch } or run on Node 18+.");

  async function request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await doFetch(`${baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers: { Authorization: `Bearer ${key}`, ...(options.headers || {}) },
      });
      const text = await response.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = text;
      }
      if (!response.ok) {
        throw new MabukuError(
          body?.error?.message ?? `Request failed with ${response.status}`,
          response.status,
          body?.error?.code,
          body,
        );
      }
      return body;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    request,
    me: () => request("/me"),
    usage: () => request("/usage"),
    catalog: (params) => request(`/catalog${buildQuery(params)}`),
    item: (type, id) => request(`/items/${encodeURIComponent(type)}/${encodeURIComponent(id)}`),
    fileUrl: (type, id) => `${baseUrl}/items/${encodeURIComponent(type)}/${encodeURIComponent(id)}/file`,
    upload: (payload) =>
      request("/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
  };
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

/**
 * Verify an incoming webhook before trusting it.
 * Pass the raw body string, the two headers, and your webhook secret.
 * Returns the parsed payload, or throws MabukuError("Invalid webhook signature").
 */
export async function verifyWebhook({ secret, timestamp, signature, body }) {
  if (!secret) throw new Error("verifyWebhook needs your webhook secret.");
  if (!globalThis.crypto?.subtle) throw new Error("WebCrypto is unavailable. Use the per-language snippets instead.");
  const encoder = new TextEncoder();
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await globalThis.crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(`${timestamp}.${body}`));
  const expected = `sha256=${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  if (!timingSafeEqual(expected, String(signature ?? ""))) {
    throw new MabukuError("Invalid webhook signature", 401, "invalid_signature");
  }
  return JSON.parse(body);
}
