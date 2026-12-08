// Every deploy replaces the hashed route chunks, so a tab still running the
// old bundle fails when it lazy-loads a route such as /signin. Reload once
// into the new build instead of showing an error.
const CHUNK_RELOAD_KEY = "fm.chunk-reload";

export function isChunkLoadError(message: string) {
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(message);
}

export function reloadForNewBuild() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - last < 10_000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Private mode can block storage; still worth one reload.
  }
  window.location.reload();
  return true;
}
