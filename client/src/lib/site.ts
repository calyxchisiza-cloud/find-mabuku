export const SITE_URL = "https://findmabuku.online";

export function publicUrl(path: string) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function canonicalOrigin() {
  if (typeof window === "undefined") return SITE_URL;
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return window.location.origin;
  return SITE_URL;
}

export function redirectAwayFromVercelHost() {
  if (typeof window === "undefined") return;
  if (!window.location.hostname.endsWith(".vercel.app")) return;
  window.location.replace(`${SITE_URL}${window.location.pathname}${window.location.search}${window.location.hash}`);
}
