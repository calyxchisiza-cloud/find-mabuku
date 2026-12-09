const STORAGE_KEY = "fm-device-id";
const PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

let cached: string | null = null;

function createId() {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c) c.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// A stable per-browser identifier used only to group activity by device. It is
// not a login of any kind: clearing site data creates a new device id.
export function getDeviceId() {
  if (cached) return cached;
  if (typeof window === "undefined") return "";
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing && PATTERN.test(existing)) {
      cached = existing;
      return existing;
    }
    const created = createId();
    localStorage.setItem(STORAGE_KEY, created);
    cached = created;
    return created;
  } catch {
    return "";
  }
}

export function deviceQuery() {
  const id = getDeviceId();
  return id ? `device=${encodeURIComponent(id)}` : "";
}
