// Openly licensed books are also kept on a public Hugging Face dataset and
// served from its CDN (see scripts/hf-mirror.ts). Admins see how much is there.
const DEFAULT_REPO = "Calyx265/find-mabuku-books";
const CACHE_MS = 10 * 60 * 1000;

export function hfMirrorRepo() {
  return (process.env.HF_MIRROR_REPO ?? DEFAULT_REPO).trim();
}

let cached: { at: number; value: { repo: string; url: string; files: number; bytes: number } | null } | null = null;

export async function hfMirrorUsage() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const repo = hfMirrorRepo();
  let value: { repo: string; url: string; files: number; bytes: number } | null = null;
  try {
    const response = await fetch(`https://huggingface.co/api/datasets/${repo}/tree/main/books?recursive=1`, { signal: AbortSignal.timeout(8000) });
    if (response.ok) {
      const entries = (await response.json()) as Array<{ type: string; size?: number }>;
      const files = entries.filter((entry) => entry.type === "file");
      value = { repo, url: `https://huggingface.co/datasets/${repo}`, files: files.length, bytes: files.reduce((sum, entry) => sum + (entry.size ?? 0), 0) };
    }
  } catch (error) {
    console.error("[HfMirror] usage check failed:", error);
    return cached?.value ?? null;
  }
  cached = { at: Date.now(), value };
  return value;
}
