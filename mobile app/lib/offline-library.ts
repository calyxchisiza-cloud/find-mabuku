import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import { MABUKU_BASE_URL, type CatalogItem } from "@/constants/mabuku";
import { buildOfflineViewerHtml } from "@/lib/pdf-viewer-html";

// Books saved "offline" are stored in the app's private document directory. They
// never appear in the device Downloads folder and only the app can open them.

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
};

export function offlineSupported(): boolean {
  return Platform.OS !== "web";
}

function rootDir(): Directory {
  return new Directory(Paths.document, ROOT_DIR);
}

function ensureRootDir(): Directory {
  const dir = rootDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function documentUrl(item: Pick<CatalogItem, "storageKey" | "sourceUrl">): string {
  if (item.storageKey?.startsWith("public/")) return `${MABUKU_BASE_URL}/manus-storage/${item.storageKey}`;
  return item.sourceUrl ?? "";
}

function pdfFileName(item: Pick<CatalogItem, "itemType" | "id">): string {
  return `${item.itemType}-${item.id}.pdf`;
}

function htmlFileName(item: Pick<CatalogItem, "itemType" | "id">): string {
  return `${item.itemType}-${item.id}.html`;
}

async function readIndex(): Promise<Record<string, OfflineEntry>> {
  const raw = await AsyncStorage.getItem(INDEX_KEY);
  if (!raw) return {};
  let parsed: Record<string, OfflineEntry> = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }

  const dir = rootDir();
  const kept: Record<string, OfflineEntry> = {};
  let changed = false;
  for (const [key, entry] of Object.entries(parsed)) {
    const file = new File(dir, entry.fileName);
    if (file.exists) kept[key] = entry;
    else changed = true;
  }
  if (changed) await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(kept));
  return kept;
}

async function writeIndex(index: Record<string, OfflineEntry>): Promise<void> {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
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

export function offlinePdfUri(entry: OfflineEntry): string | null {
  const file = new File(rootDir(), entry.fileName);
  return file.exists ? file.uri : null;
}

let vendorPromise: Promise<{ lib: string; worker: string }> | null = null;

async function ensurePdfjsVendor(): Promise<{ lib: string; worker: string }> {
  if (!vendorPromise) {
    vendorPromise = (async () => {
      const dir = ensureRootDir();
      const vendorDir = new Directory(dir, VENDOR_DIR);
      if (!vendorDir.exists) vendorDir.create({ intermediates: true, idempotent: true });

      const libFile = new File(vendorDir, "pdf.min.js");
      const workerFile = new File(vendorDir, "pdf.worker.min.js");
      if (!libFile.exists || (libFile.size ?? 0) < 100_000) {
        await File.downloadFileAsync(`${PDFJS_CDN}/pdf.min.js`, libFile, { idempotent: true });
      }
      if (!workerFile.exists || (workerFile.size ?? 0) < 500_000) {
        await File.downloadFileAsync(`${PDFJS_CDN}/pdf.worker.min.js`, workerFile, { idempotent: true });
      }
      return { lib: await libFile.text(), worker: await workerFile.text() };
    })().catch((error) => {
      vendorPromise = null;
      throw error;
    });
  }
  return vendorPromise;
}

async function ensureViewerFile(): Promise<File> {
  const vendorDir = new Directory(ensureRootDir(), VENDOR_DIR);
  if (!vendorDir.exists) vendorDir.create({ intermediates: true, idempotent: true });
  const viewerFile = new File(vendorDir, "viewer.html");
  if (viewerFile.exists && (viewerFile.size ?? 0) > 200_000) return viewerFile;
  const vendor = await ensurePdfjsVendor();
  const html = buildOfflineViewerHtml(vendor.lib, vendor.worker);
  if (viewerFile.exists) viewerFile.delete();
  await viewerFile.write(html);
  return viewerFile;
}

let viewerPromise: Promise<File> | null = null;

function legacyHtmlFile(entry: OfflineEntry): File {
  return new File(rootDir(), htmlFileName(entry.item));
}

// The viewer is shared by every saved book; the book's file name rides in the
// URL hash. Legacy per-book HTML (one giant file per book) is removed here.
export async function ensureOfflineViewer(entry: OfflineEntry): Promise<string | null> {
  if (Platform.OS !== "android") return offlinePdfUri(entry);
  const pdfFile = new File(rootDir(), entry.fileName);
  if (!pdfFile.exists) return null;
  const legacy = legacyHtmlFile(entry);
  if (legacy.exists) {
    try {
      legacy.delete();
    } catch {
      // Reclaiming space is best-effort.
    }
  }
  if (!viewerPromise) {
    viewerPromise = ensureViewerFile().catch((error) => {
      viewerPromise = null;
      throw error;
    });
  }
  const viewer = await viewerPromise;
  return `${viewer.uri}#${encodeURIComponent(`../${entry.fileName}`)}`;
}

export async function saveOffline(
  item: CatalogItem,
  onProgress?: (fraction: number) => void,
): Promise<OfflineEntry> {
  if (!offlineSupported()) throw new Error("Offline saving is only available in the app.");
  const url = documentUrl(item);
  if (!url) throw new Error("This item has no downloadable file.");

  const dir = ensureRootDir();
  const pdfFile = new File(dir, pdfFileName(item));
  if (pdfFile.exists) pdfFile.delete();

  const downloaded = await File.downloadFileAsync(url, pdfFile, {
    idempotent: true,
    onProgress: onProgress
      ? ({ bytesWritten, totalBytes }) => {
          if (totalBytes > 0) onProgress(Math.min(0.95, bytesWritten / totalBytes));
        }
      : undefined,
  });
  if (!downloaded.exists || !(downloaded.size && downloaded.size > 10240)) {
    if (downloaded.exists) downloaded.delete();
    throw new Error("The download did not complete. Check your connection and try again.");
  }

  const entry: OfflineEntry = {
    key: item.key,
    title: item.title,
    item,
    fileName: pdfFileName(item),
    bytes: downloaded.size ?? 0,
    savedAt: new Date().toISOString(),
  };

  if (Platform.OS === "android") {
    try {
      await ensureViewerFile();
    } catch {
      // The PDF is saved; the viewer is retried the first time it is opened.
    }
  }

  const index = await readIndex();
  index[entry.key] = entry;
  await writeIndex(index);
  onProgress?.(1);
  return entry;
}

export async function removeOffline(key: string): Promise<void> {
  if (!offlineSupported()) return;
  const index = await readIndex();
  const entry = index[key];
  if (entry) {
    const dir = rootDir();
    for (const name of [entry.fileName, htmlFileName(entry.item)]) {
      const file = new File(dir, name);
      if (file.exists) {
        try {
          file.delete();
        } catch {
          // Keep going: the index is the source of truth for the shelf.
        }
      }
    }
    delete index[key];
    await writeIndex(index);
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
