import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "mabuku:save-data";
/** Files above this size wait for a tap when Save data is on. */
export const SAVE_DATA_THRESHOLD_BYTES = 15 * 1024 * 1024;

function systemSaveData() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(connection?.saveData);
}

/** Save-data preference: the reader's own choice, else the phone's data saver. */
export function useSaveData() {
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? systemSaveData() : stored === "1";
  });
  const update = useCallback((next: boolean) => {
    setEnabled(next);
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  }, []);
  return [enabled, update] as const;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** Hosted file size from the library API (null while loading or unknown). */
export function useFileSize(itemType: string | undefined, id: number | undefined, enabled: boolean) {
  const [bytes, setBytes] = useState<number | null>(null);
  useEffect(() => {
    setBytes(null);
    if (!enabled || !itemType || !id) return;
    let cancelled = false;
    fetch(`/api/library/${itemType}/${id}/size`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { bytes?: number | null } | null) => {
        if (!cancelled && typeof body?.bytes === "number") setBytes(body.bytes);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [itemType, id, enabled]);
  return bytes;
}
