import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import { MABUKU_BASE_URL, type CatalogItem } from "@/constants/mabuku";
import * as Auth from "@/lib/_core/auth";
import { recordError } from "@/lib/last-error";
import { buildOfflineViewerHtml } from "@/lib/pdf-viewer-html";

// Books saved "offline" are stored in the app's private document directory. They
// never appear in the device Downloads folder and only the app can open them.
// This layer uses expo-file-system's stable async API and never throws at the
// call sites that feed the UI: a damaged index or unreadable file degrades to an
// empty shelf instead of taking the app down.

const INDEX_KEY = "mabuku.offline.v1";
const ROOT_DIR = "offline-library";
const VENDOR_DIR = "vendor";
const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174";

export type OfflineEntry = {
  key: string;
  title: string;
  item: CatalogItem;
  fileName: string;
  bytes: number;
  savedAt: string;
  mimeType?: string;
};

export function offlineSupported(): boolean {
  return Platform.OS !== "web";
}

function rootDirUri(): string {
  const base = FileSystem.documentDirectory;
  return base ? `${base}${ROOT_DIR}/` : "";
}

function fileUri(name: string): string {
  const dir = rootDirUri();
  return dir ? `${dir}${name}` : "";
}

async function pathExists(uri: string): Promise<{ exists: boolean; size: number }> {
  if (!uri) return { exists: false, size: 0 };
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return { exists: false, size: 0 };
    return { exists: true, size: typeof info.size === "number" ? info.size : 0 };
  } catch {
    return { exists: false, size: 0 };
  }
}

async function removePath(uri: string): Promise<void> {
  if (!uri) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Removal is best-effort; the index decides what the shelf shows.
  }
}

function documentUrl(item: Pick<CatalogItem, "itemType" | "id" | "storageKey" | "sourceUrl">): string {
  // Hosted books go through the gated download route so the paid subscription
  // is enforced; external links are opened from the browser instead.
  if (item.storageKey?.startsWith("public/")) return `${MABUKU_BASE_URL}/api/library/${item.itemType}/${item.id}/download`;
  return item.sourceUrl ?? "";
}

function codedError(message: string, code: "auth_required" | "subscription_required" | "signin_required") {
  const error = new Error(message) as Error & { code?: string };
  error.code = code;
  return error;
}

function pdfFileName(item: Pick<CatalogItem, "itemType" | "id">): string {
  return `${item.itemType}-${item.id}.pdf`;
}

function htmlFileName(item: Pick<CatalogItem, "itemType" | "id">): string {
  return `${item.itemType}-${item.id}.html`;
}

function isOfflineEntry(value: unknown): value is OfflineEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<OfflineEntry> & { item?: Partial<CatalogItem> };
  return (
    typeof entry.key === "string" &&
    typeof entry.title === "string" &&
    typeof entry.fileName === "string" &&
    /^[A-Za-z0-9_-]+\.(pdf|docx|doc)$/.test(entry.fileName) &&
    typeof entry.savedAt === "string" &&
    typeof entry.bytes === "number" &&
    !!entry.item &&
    typeof entry.item === "object" &&
    entry.item.key === entry.key &&
    typeof entry.item.title === "string"
  );
}

/** Determine file extension from a Content-Type header value. Defaults to "pdf". */
function extFromContentType(contentType: string): "pdf" | "docx" | "doc" {
  const ct = contentType.toLowerCase();
  if (ct.includes("pdf")) return "pdf";
  if (ct.includes("wordprocessingml") || ct.includes("openxmlformats")) return "docx";
  if (ct.includes("msword")) return "doc";
  return "pdf";
}

/** Returns true if the entry's file should be rendered by PDF.js (i.e. it's a PDF). */
export function entryIsPdf(entry: OfflineEntry): boolean {
  return entry.fileName.endsWith(".pdf");
}

async function readIndex(): Promise<Record<string, OfflineEntry>> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};

    const kept: Record<string, OfflineEntry> = {};
    let changed = false;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isOfflineEntry(value)) {
        changed = true;
        continue;
      }
      const info = await pathExists(fileUri(value.fileName));
      if (info.exists) kept[key] = value;
      else changed = true;
    }
    if (changed) await writeIndex(kept);
    return kept;
  } catch (error) {
    void recordError("Could not read the offline shelf index", String(error));
    return {};
  }
}

async function writeIndex(index: Record<string, OfflineEntry>): Promise<boolean> {
  try {
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
    return true;
  } catch (error) {
    void recordError("Could not write the offline shelf index", String(error));
    return false;
  }
}

export async function getOfflineItems(): Promise<CatalogItem[]> {
  if (!offlineSupported()) return [];
  const index = await readIndex();
  return Object.values(index)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .map((entry) => entry.item);
}

export async function getOfflineEntries(): Promise<OfflineEntry[]> {
  if (!offlineSupported()) return [];
  const index = await readIndex();
  return Object.values(index).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function getOfflineEntry(key: string): Promise<OfflineEntry | null> {
  if (!offlineSupported()) return null;
  const index = await readIndex();
  return index[key] ?? null;
}

async function offlinePdfUri(entry: OfflineEntry): Promise<string | null> {
  const uri = fileUri(entry.fileName);
  const info = await pathExists(uri);
  return info.exists ? uri : null;
}

let vendorPromise: Promise<{ lib: string; worker: string }> | null = null;

async function downloadIfMissing(uri: string, url: string, minBytes: number): Promise<void> {
  const info = await pathExists(uri);
  if (info.exists && info.size >= minBytes) return;
  await removePath(uri);
  const result = await FileSystem.downloadAsync(url, uri);
  if (!result || (typeof result.status === "number" && (result.status < 200 || result.status >= 400))) {
    throw new Error(`Could not download the reader engine (${result?.status ?? "no response"}).`);
  }
}

export async function ensurePdfjsVendor(): Promise<{ lib: string; worker: string }> {
  if (!vendorPromise) {
    vendorPromise = (async () => {
      const vendorDir = fileUri(`${VENDOR_DIR}/`);
      if (!vendorDir) throw new Error("This device has no writable app storage.");
      await FileSystem.makeDirectoryAsync(vendorDir, { intermediates: true });
      const libUri = fileUri(`${VENDOR_DIR}/pdf.min.js`);
      const workerUri = fileUri(`${VENDOR_DIR}/pdf.worker.min.js`);
      await downloadIfMissing(libUri, `${PDFJS_CDN}/pdf.min.js`, 100_000);
      await downloadIfMissing(workerUri, `${PDFJS_CDN}/pdf.worker.min.js`, 500_000);
      const [lib, worker] = await Promise.all([
        FileSystem.readAsStringAsync(libUri),
        FileSystem.readAsStringAsync(workerUri),
      ]);
      return { lib, worker };
    })().catch((error) => {
      vendorPromise = null;
      throw error;
    });
  }
  return vendorPromise;
}

async function ensureViewerFile(): Promise<string> {
  const viewerUri = fileUri(`${VENDOR_DIR}/viewer.html`);
  if (!viewerUri) throw new Error("This device has no writable app storage.");
  const info = await pathExists(viewerUri);
  if (info.exists && info.size > 200_000) return viewerUri;
  const vendor = await ensurePdfjsVendor();
  const html = buildOfflineViewerHtml(vendor.lib, vendor.worker);
  await FileSystem.writeAsStringAsync(viewerUri, html);
  return viewerUri;
}

let viewerPromise: Promise<string> | null = null;

// The viewer is shared by every saved book; the book's file name rides in the
// URL hash. Legacy per-book HTML (one giant file per book) is removed here.
// For non-PDF files (DOCX, DOC) the raw file:// URI is returned so the caller
// can open the document with a system viewer instead of PDF.js.
export async function ensureOfflineViewer(entry: OfflineEntry): Promise<string | null> {
  try {
    const localUri = await offlinePdfUri(entry);
    if (!localUri) return null;

    // Non-PDF: return raw URI — the reader opens these with a native/system viewer
    if (!entryIsPdf(entry)) return localUri;

    if (Platform.OS !== "android") return localUri;
    void removePath(fileUri(htmlFileName(entry.item)));
    if (!viewerPromise) {
      viewerPromise = ensureViewerFile().catch((error) => {
        viewerPromise = null;
        throw error;
      });
    }
    const viewerUri = await viewerPromise;
    return `${viewerUri}#${encodeURIComponent(`../${entry.fileName}`)}`;
  } catch (error) {
    void recordError("Could not prepare the offline reader", String(error));
    return null;
  }
}

export async function saveOffline(
  item: CatalogItem,
  onProgress?: (fraction: number) => void,
): Promise<OfflineEntry> {
  if (!offlineSupported()) throw new Error("Offline saving is only available in the app.");
  const url = documentUrl(item);
  if (!url) throw new Error("This item has no downloadable file.");
  const hosted = Boolean(item.storageKey?.startsWith("public/"));
  const token = hosted ? await Auth.getSessionToken() : null;
  if (hosted && !token) {
    throw codedError("Sign in to download books.", "auth_required");
  }
  const dir = rootDirUri();
  if (!dir) throw new Error("This device has no writable app storage.");

  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const pdfUri = fileUri(pdfFileName(item));
  await removePath(pdfUri);

  const download = FileSystem.createDownloadResumable(
    url,
    pdfUri,
    token ? { headers: { Authorization: `Bearer ${token}` } } : {},
    (progress) => {
      const total = progress.totalBytesExpectedToWrite;
      if (onProgress && total > 0) onProgress(Math.min(0.95, progress.totalBytesWritten / total));
    },
  );
  const result = await download.downloadAsync();
  if (result?.status === 401) {
    await removePath(pdfUri);
    throw codedError("Sign in to download books.", "auth_required");
  }
  if (result?.status === 402) {
    await removePath(pdfUri);
    throw codedError("Mabuku Plus unlocks unlimited downloads.", "subscription_required");
  }
  if (result?.status === 403) {
    await removePath(pdfUri);
    throw codedError("You have used your free downloads. Sign in for more or get Mabuku Plus.", "signin_required");
  }
  if (!result || (typeof result.status === "number" && (result.status < 200 || result.status >= 400))) {
    await removePath(pdfUri);
    throw new Error("The download did not complete. Check your connection and try again.");
  }

  // Detect actual file type from Content-Type response header so DOCX/DOC files
  // are saved with the right extension instead of always ".pdf".
  const contentType =
    result?.headers?.["content-type"] ??
    result?.headers?.["Content-Type"] ??
    (result as unknown as { mimeType?: string })?.mimeType ??
    "";
  const ext = extFromContentType(contentType);
  const finalFileName = `${item.itemType}-${item.id}.${ext}`;
  const finalUri = fileUri(finalFileName);

  // Rename if the extension differs from the initial ".pdf" placeholder name
  if (finalUri !== pdfUri) {
    await removePath(finalUri); // clear any stale copy
    await FileSystem.moveAsync({ from: pdfUri, to: finalUri });
  }

  const info = await pathExists(finalUri);
  if (!info.exists || info.size <= 10240) {
    await removePath(finalUri);
    throw new Error("The downloaded file was empty. Check your connection and try again.");
  }

  const entry: OfflineEntry = {
    key: item.key,
    title: item.title,
    item,
    fileName: finalFileName,
    bytes: info.size,
    savedAt: new Date().toISOString(),
    mimeType: contentType || undefined,
  };

  // Pre-build the PDF.js viewer only for PDF files (not needed for DOCX/DOC)
  if (Platform.OS === "android" && ext === "pdf") {
    try {
      await ensureViewerFile();
    } catch {
      // The PDF is saved; the viewer is retried the first time it is opened.
    }
  }

  const index = await readIndex();
  index[entry.key] = entry;
  if (!(await writeIndex(index))) {
    throw new Error("This book was downloaded but could not be added to your shelf.");
  }
  onProgress?.(1);
  return entry;
}

export async function removeOffline(key: string): Promise<void> {
  if (!offlineSupported()) return;
  try {
    const index = await readIndex();
    const entry = index[key];
    if (!entry) return;
    await removePath(fileUri(entry.fileName));
    await removePath(fileUri(htmlFileName(entry.item)));
    delete index[key];
    await writeIndex(index);
  } catch (error) {
    void recordError("Could not remove the offline copy", String(error));
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
