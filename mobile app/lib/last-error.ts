import AsyncStorage from "@react-native-async-storage/async-storage";

// Keeps the most recent runtime error on the device so a release build can show
// what failed instead of dying silently. Never throws: diagnostics must not
// become the next crash.

const KEY = "mabuku.last-error.v1";

export type RecordedError = {
  message: string;
  detail?: string;
  at: string;
};

export async function recordError(message: string, detail?: string): Promise<void> {
  try {
    const entry: RecordedError = {
      message: message.slice(0, 300),
      detail: detail ? detail.slice(0, 1200) : undefined,
      at: new Date().toISOString(),
    };
    await AsyncStorage.setItem(KEY, JSON.stringify(entry));
  } catch {
    // Diagnostics are best-effort.
  }
}

export async function readLastError(): Promise<RecordedError | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const entry = parsed as Partial<RecordedError>;
    if (typeof entry.message !== "string") return null;
    return { message: entry.message, detail: entry.detail, at: typeof entry.at === "string" ? entry.at : "" };
  } catch {
    return null;
  }
}

export async function clearLastError(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Best-effort.
  }
}
