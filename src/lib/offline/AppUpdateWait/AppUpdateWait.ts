import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";
import { clearSavedAppCopy } from "@/lib/offline/clearSavedAppCopy";
import {
  isAppUpdatingError,
  MAIN_TABLE_NAME,
} from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";

/**
 * - `idle`: no update is known to be in progress.
 * - `waiting`: an update is in progress and the page reloads by itself.
 * - `held`: unfinished work has held at least ten automatic tries.
 * - `stopped`: every automatic try was used, so the person decides.
 */
export type AppUpdateWaitStatus = "idle" | "waiting" | "held" | "stopped";

/** What must survive a reload of this tab. */
type SavedWait = {
  tryCount: number;
  lastTriedAtMs: number;
};

/** sessionStorage key, so each tab counts its own tries. */
const SAVED_WAIT_KEY = "ava:app-update-wait";

const FIRST_TRY_DELAY_MS = 5_000;
const TRY_INTERVAL_MS = 60_000;
const REACHABILITY_TIMEOUT_MS = 10_000;
const MAIN_TABLE_PROBE_TIMEOUT_MS = 10_000;
const CLEANUP_WAIT_TIMEOUT_MS = 10_000;
const MAX_TRY_COUNT = 30;
const HELD_TRY_COUNT = 10;

/**
 * A saved wait older than this belongs to an update that has finished. It is
 * longer than one interval because a reloaded page needs time to start and to
 * read the main table again.
 */
const SAVED_WAIT_MAX_AGE_MS = 3 * TRY_INTERVAL_MS;

let status: AppUpdateWaitStatus = "idle";
let nextTryTimer: ReturnType<typeof setTimeout> | undefined;
let attemptInProgress = false;
let manualAttemptRequested = false;
let probingWork = false;
let activeTryCount: number | undefined;
let cleanupInProgress: Promise<void> | undefined;
const listeners = new Set<() => void>();

function _setStatus(nextStatus: AppUpdateWaitStatus): void {
  status = nextStatus;
  listeners.forEach((listener) => {
    listener();
  });
}

function _readSavedWait(): SavedWait | undefined {
  try {
    const savedText = sessionStorage.getItem(SAVED_WAIT_KEY);
    if (savedText === null) {
      return undefined;
    }
    const { tryCount, lastTriedAtMs } = JSON.parse(savedText) as SavedWait;
    const isCurrent = Date.now() - lastTriedAtMs < SAVED_WAIT_MAX_AGE_MS;
    return isCurrent ? { tryCount, lastTriedAtMs } : undefined;
  } catch {
    // Storage is unavailable or holds something else: count from zero.
    return undefined;
  }
}

/** Whether the count was saved, so that it is still known after a reload. */
function _saveTryCount(tryCount: number): boolean {
  try {
    const savedWait: SavedWait = { tryCount, lastTriedAtMs: Date.now() };
    sessionStorage.setItem(SAVED_WAIT_KEY, JSON.stringify(savedWait));
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether leaving now would lose work that can still finish behind the update
 * screen: an upload, a file that is still being converted, or a map that is
 * still saving. The last two have `beforeunload` guards, and dispatching the
 * event runs those guards without leaving the page.
 */
function _isWorkStillRunning(): boolean {
  if (UploadsInProgress.hasAny()) {
    return true;
  }
  const event = new Event("beforeunload", { cancelable: true });
  probingWork = true;
  try {
    window.dispatchEvent(event);
  } finally {
    probingWork = false;
  }
  return event.defaultPrevented;
}

function _isAutomaticReloadHeld(): boolean {
  if (status !== "waiting" && status !== "held") {
    return true;
  }
  if (!_isWorkStillRunning()) {
    return false;
  }
  if ((activeTryCount ?? 0) >= HELD_TRY_COUNT && status !== "held") {
    _setStatus("held");
  }
  return true;
}

/**
 * Whether a reload would reach the server. Clearing the saved copy without a
 * connection would replace the app with the browser's own offline page. The
 * service worker does not answer `HEAD`, so this always asks the network.
 */
async function _isAppReachable(): Promise<boolean> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetch("/", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      })
        .then((response) => {
          return response.ok;
        })
        .catch(() => {
          return false;
        }),
      new Promise<boolean>((resolve) => {
        timeout = setTimeout(() => {
          controller.abort();
          resolve(false);
        }, REACHABILITY_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function _waitForCleanup(): Promise<boolean> {
  cleanupInProgress ??= clearSavedAppCopy();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const finished = await Promise.race([
      cleanupInProgress.then(() => {
        return true;
      }),
      new Promise<boolean>((resolve) => {
        timeout = setTimeout(() => {
          return resolve(false);
        }, CLEANUP_WAIT_TIMEOUT_MS);
      }),
    ]);
    if (finished) {
      cleanupInProgress = undefined;
    }
    return finished;
  } finally {
    clearTimeout(timeout);
  }
}

async function _clearSavedCopyAndReload(manual: boolean): Promise<void> {
  manualAttemptRequested ||= manual;
  if (attemptInProgress) {
    return;
  }
  attemptInProgress = true;
  try {
    if (!(await _isAppReachable())) {
      return;
    }
    if (!manualAttemptRequested && _isAutomaticReloadHeld()) {
      return;
    }
    if (!(await _waitForCleanup())) {
      return;
    }
    if (!manualAttemptRequested && _isAutomaticReloadHeld()) {
      return;
    }
    if (manualAttemptRequested) {
      window.addEventListener("beforeunload", _askWhileUploading);
    }
    window.location.reload();
  } finally {
    attemptInProgress = false;
    manualAttemptRequested = false;
  }
}

function _scheduleNextTry(delayMs: number): void {
  clearTimeout(nextTryTimer);
  nextTryTimer = setTimeout(_tryAutomatically, delayMs);
}

function _tryAutomatically(): void {
  const tryCount = (activeTryCount ?? 0) + 1;
  activeTryCount = tryCount;
  if (!_saveTryCount(tryCount)) {
    // Without a count, reloading by itself would never end.
    _setStatus("stopped");
    return;
  }
  // Still here a minute from now means the reload was held back or failed.
  if (tryCount < MAX_TRY_COUNT) {
    _scheduleNextTry(TRY_INTERVAL_MS);
  } else {
    nextTryTimer = setTimeout(() => {
      _setStatus("stopped");
    }, TRY_INTERVAL_MS);
  }
  if (attemptInProgress) {
    if (!manualAttemptRequested) {
      _isAutomaticReloadHeld();
    }
    return;
  }
  if (!_isAutomaticReloadHeld()) {
    void _clearSavedCopyAndReload(false);
  }
}

function _reportError(error: unknown): void {
  if (status !== "idle" || !isAppUpdatingError(error)) {
    return;
  }
  const tryCount = _readSavedWait()?.tryCount ?? 0;
  activeTryCount = tryCount;
  if (tryCount >= MAX_TRY_COUNT) {
    _setStatus("stopped");
    return;
  }
  _setStatus("waiting");
  _scheduleNextTry(tryCount === 0 ? FIRST_TRY_DELAY_MS : TRY_INTERVAL_MS);
}

/**
 * Throws the main table's own error when it is missing, and returns for every
 * other answer. The app often fails on something else first, because a release
 * that renames the table renames columns and values with it. A `GET`, because
 * the client library reports no error for a `HEAD` without a body.
 */
async function _assertNotUpdating(): Promise<void> {
  if (!isAppUpdateWaitEnabled()) {
    return;
  }
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      AvaSupabase.db()
        .from(MAIN_TABLE_NAME)
        .select("id")
        .limit(1)
        .abortSignal(controller.signal)
        .throwOnError(),
      new Promise<void>((resolve) => {
        timeout = setTimeout(() => {
          controller.abort();
          resolve();
        }, MAIN_TABLE_PROBE_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    if (isAppUpdatingError(error)) {
      throw error;
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function _checkForUpdate(): Promise<void> {
  try {
    await _assertNotUpdating();
  } catch (error) {
    _reportError(error);
  }
}

function _resume(): void {
  if (!isAppUpdateWaitEnabled()) {
    return;
  }
  if (_readSavedWait() !== undefined) {
    void _checkForUpdate();
  }
}

function _tryAgain(): void {
  activeTryCount = 1;
  _saveTryCount(1);
  _setStatus("waiting");
  _scheduleNextTry(TRY_INTERVAL_MS);
  void _clearSavedCopyAndReload(true);
}

function _askWhileUploading(event: BeforeUnloadEvent): void {
  if (probingWork) {
    return;
  }
  window.removeEventListener("beforeunload", _askWhileUploading);
  if (UploadsInProgress.hasAny()) {
    event.preventDefault();
  }
}

function _runOnceOver(callback: () => void): void {
  if (!isAppUpdateWaitEnabled()) {
    callback();
    return;
  }
  if (_readSavedWait() === undefined) {
    callback();
    return;
  }
  setTimeout(() => {
    if (status !== "idle") {
      return;
    }
    try {
      sessionStorage.removeItem(SAVED_WAIT_KEY);
    } catch {
      // It expires by its age.
    }
    callback();
  }, TRY_INTERVAL_MS);
}

/**
 * Waits out a release that changes the database under an open tab, then brings
 * the person to the newer version without a manual reload.
 *
 * Every try clears the browser's saved copy of the app and reloads the page.
 * The tries are counted per tab and survive the reloads. A minute in which the
 * reload was held back for unfinished work counts as a try too.
 */
export const AppUpdateWait = {
  /**
   * Starts waiting if `error` shows that an update is in progress, and does
   * nothing for any other error. Safe to call repeatedly.
   */
  reportError: _reportError,
  /** Asks for the main table, and starts waiting if it is missing. */
  checkForUpdate: _checkForUpdate,
  /**
   * Throws if the main table is missing. Call it before an answer that an
   * update can falsify, such as refusing access: roles are renamed with it.
   */
  assertNotUpdating: _assertNotUpdating,
  /** Goes on waiting when this page load is itself one of the tries. */
  resume: _resume,
  /** Starts a new round of tries, beginning now. */
  tryAgain: _tryAgain,
  /**
   * Runs `callback` now, or, when this page load is itself one of the tries,
   * once a full interval passes without the update being noticed again.
   * Installing the app's offline copy goes through this, so that a waiting tab
   * does not download the whole app again on every try.
   */
  runOnceOver: _runOnceOver,
  /** Current status, for `useSyncExternalStore`. */
  getStatus: (): AppUpdateWaitStatus => {
    return status;
  },
  /** Subscribes to status changes, for `useSyncExternalStore`. */
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
