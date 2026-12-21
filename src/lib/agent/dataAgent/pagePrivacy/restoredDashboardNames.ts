const STORAGE_KEY = "ava.privacy.restoredDashboardNameHashes";
const MAX_STORED_HASHES = 200;

const _memoryHashes = new Set<string>();

function _normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Non-reversible 64-bit FNV-1a hex fingerprint so no plaintext is stored. */
function _hashTitle(title: string): string {
  const [h1, h2] = Array.from(_normalizeTitle(title)).reduce(
    ([acc1, acc2], char, index) => {
      const code = char.charCodeAt(0);
      return [
        Math.imul(acc1 ^ code, 0x01000193),
        Math.imul(acc2 ^ (code + index), 0x85ebca6b),
      ] as const;
    },
    [0x811c9dc5, 0x9e3779b9] as const,
  );
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function _readStoredHashes(): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => {
          return typeof item === "string";
        })
      : [];
  } catch {
    return [];
  }
}

function _writeStoredHashes(hashes: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify(hashes.slice(-MAX_STORED_HASHES)),
    );
  } catch {
    // Storage may be unavailable in non-browser environments.
  }
}

/**
 * Records a dashboard title that was created by restoring a vault placeholder
 * so hosted turns continue to hide it even after Save and reopen in a fresh
 * chat with an empty placeholder vault.
 */
export function markRestoredDashboardTitle(title: string): void {
  const normalized = _normalizeTitle(title);
  if (!normalized) {
    return;
  }
  const hash = _hashTitle(normalized);
  _memoryHashes.add(hash);
  const stored = _readStoredHashes();
  if (!stored.includes(hash)) {
    _writeStoredHashes([...stored, hash]);
  }
}

/** True when `title` matches a dashboard name restored from a placeholder. */
export function isRestoredDashboardTitle(title: string): boolean {
  const normalized = _normalizeTitle(title);
  if (!normalized) {
    return false;
  }
  const hash = _hashTitle(normalized);
  if (_memoryHashes.has(hash)) {
    return true;
  }
  if (_readStoredHashes().includes(hash)) {
    _memoryHashes.add(hash);
    return true;
  }
  return false;
}

/** Clears in-memory and stored restored-title hashes; for tests only. */
export function resetRestoredDashboardTitlesForTest(): void {
  _memoryHashes.clear();
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
