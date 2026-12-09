import type { Request } from "express";

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

export type DeviceType = "phone" | "tablet" | "laptop" | "other";

export type DeviceInfo = {
  deviceType: DeviceType;
  browser: string;
  os: string;
  label: string;
};

export function clientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = (raw ?? "").split(",")[0].trim();
  const socket = req.socket?.remoteAddress ?? "";
  const ip = first || req.ip || socket;
  return ip.replace(/^::ffff:/i, "").slice(0, 64);
}

export function readDeviceId(req: Request): string {
  const header = req.headers["x-device-id"];
  const raw = (Array.isArray(header) ? header[0] : header) ?? (typeof req.query.device === "string" ? req.query.device : "");
  const value = String(raw ?? "").trim();
  return DEVICE_ID_PATTERN.test(value) ? value : "";
}

export function userAgentOf(req: Request): string {
  const ua = req.headers["user-agent"];
  return String((Array.isArray(ua) ? ua[0] : ua) ?? "").slice(0, 400);
}

// Chromium browsers send the device model only after the site asks for it via
// Accept-CH; the mobile app sends the same header itself. Values are best-effort:
// Safari on iOS never shares a model.
export function readDeviceModel(req: Request): string {
  const header = req.headers["sec-ch-ua-model"];
  const raw = String((Array.isArray(header) ? header[0] : header) ?? "").replace(/"/g, "").trim();
  if (!raw || /^(unknown|generic|unknown model)$/i.test(raw)) return "";
  return raw.slice(0, 64);
}

// Server-side only: clients never send the label, so nobody can disguise a
// device as something else in the admin list.
export function parseUserAgent(ua: string, model = ""): DeviceInfo {
  const s = ua || "";
  const isApp = /FindMabukuApp/i.test(s);
  let os = "Unknown OS";
  if (/Windows NT/i.test(s)) os = "Windows";
  else if (/Android/i.test(s)) os = "Android";
  else if (/iPhone|iPod/i.test(s)) os = "iOS";
  else if (/iPad/i.test(s)) os = "iPadOS";
  else if (/Macintosh|Mac OS X/i.test(s)) os = "Mac";
  else if (/CrOS/i.test(s)) os = "ChromeOS";
  else if (/Linux/i.test(s)) os = "Linux";

  let browser = "Browser";
  if (isApp) browser = "Mabuku app";
  else if (/Edg\//i.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(s)) browser = "Opera";
  else if (/SamsungBrowser/i.test(s)) browser = "Samsung Internet";
  else if (/Firefox\/|FxiOS/i.test(s)) browser = "Firefox";
  else if (/Chrome\/|CriOS/i.test(s)) browser = "Chrome";
  else if (/Safari/i.test(s)) browser = "Safari";

  let deviceType: DeviceType = "other";
  if (/iPad|Tablet/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s))) deviceType = "tablet";
  else if (/iPhone|iPod|Android|Windows Phone|Mobile/i.test(s)) deviceType = "phone";
  else if (/Windows|Macintosh|Mac OS X|Linux|CrOS/i.test(s)) deviceType = "laptop";

  const deviceWord = deviceType === "other" ? "device" : deviceType;
  const label = model ? `${model} · ${browser}` : `${os} ${deviceWord} · ${browser}`;
  return { deviceType, browser, os, label };
}
