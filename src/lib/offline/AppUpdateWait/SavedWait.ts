/** What must survive a reload of this tab. */
type SavedWaitRecord = {
  tryCount: number;
  lastTriedAtMs: number;
};

const SAVED_WAIT_KEY = "ava:app-update-wait";
const TRY_INTERVAL_MS = 60_000;

/**
 * A saved wait older than this belongs to an update that has finished. It is
 * longer than one interval because a reloaded page needs time to start and to
 * read the main table again.
 */
const SAVED_WAIT_MAX_AGE_MS = 3 * TRY_INTERVAL_MS;

function _read(): SavedWaitRecord | undefined {
  try {
    const savedText = sessionStorage.getItem(SAVED_WAIT_KEY);
    if (savedText === null) {
      return undefined;
    }
    const { tryCount, lastTriedAtMs } = JSON.parse(
      savedText,
    ) as SavedWaitRecord;
    const isCurrent = Date.now() - lastTriedAtMs < SAVED_WAIT_MAX_AGE_MS;
    return isCurrent ? { tryCount, lastTriedAtMs } : undefined;
  } catch {
    // Storage is unavailable or holds something else: count from zero.
    return undefined;
  }
}

function _saveTryCount(tryCount: number): boolean {
  try {
    const savedWait: SavedWaitRecord = { tryCount, lastTriedAtMs: Date.now() };
    sessionStorage.setItem(SAVED_WAIT_KEY, JSON.stringify(savedWait));
    return true;
  } catch {
    return false;
  }
}

/**
 * Persists this tab's update-wait try count in `sessionStorage` so counts
 * survive reloads. Read and written by `AppUpdateWait` and
 * `createResumedWaitController`.
 */
export const SavedWait = {
  /** `sessionStorage` key, so each tab counts its own tries. */
  KEY: SAVED_WAIT_KEY,
  /** Reads the current tab's saved wait count if it has not expired. */
  read: _read,
  /** Whether the count was saved, so that it is still known after a reload. */
  saveTryCount: _saveTryCount,
};
