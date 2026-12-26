import { createResumedWaitController } from "@/lib/offline/AppUpdateWait/createResumedWaitController";
import { isAppReachable } from "@/lib/offline/AppUpdateWait/isAppReachable";
import { probeMainTable } from "@/lib/offline/AppUpdateWait/probeMainTable";
import {
  readSavedWait,
  saveTryCount,
} from "@/lib/offline/AppUpdateWait/savedWait";
import { clearSavedAppCopy } from "@/lib/offline/clearSavedAppCopy";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";
import { isAppUpdatingError } from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";

/**
 * - `idle`: no update is known to be in progress.
 * - `waiting`: an update is in progress and the page reloads by itself.
 * - `held`: unfinished work has held at least ten automatic tries.
 * - `stopped`: every automatic try was used, so the person decides.
 */
export type AppUpdateWaitStatus = "idle" | "waiting" | "held" | "stopped";

const FIRST_TRY_DELAY_MS = 5_000;
const TRY_INTERVAL_MS = 60_000;
const CLEANUP_WAIT_TIMEOUT_MS = 10_000;
const MAX_TRY_COUNT = 30;
const HELD_TRY_COUNT = 10;

let status: AppUpdateWaitStatus = "idle";
let nextTryTimer: ReturnType<typeof setTimeout> | undefined;
let attemptInProgress = false;
let manualAttemptRequested = false;
let probingWork = false;
let activeTryCount: number | undefined;
const listeners = new Set<() => void>();

const resumedWait = createResumedWaitController({
  getStatus: () => status,
  getActiveTryCount: () => activeTryCount,
  setActiveTryCount: (count) => { activeTryCount = count; },
  onMissingTable: _reportError,
  onExhausted: () => { _setStatus("stopped"); },
  tryIntervalMs: TRY_INTERVAL_MS,
  maxTryCount: MAX_TRY_COUNT,
});

function _setStatus(nextStatus: AppUpdateWaitStatus): void {
  status = nextStatus;
  listeners.forEach((listener) => {
    listener();
  });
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

async function _waitForCleanup(): Promise<boolean> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  try {
    await Promise.race([
      clearSavedAppCopy({ signal: controller.signal }),
      new Promise<void>((resolve) => {
        timeout = setTimeout(() => {
          timedOut = true;
          controller.abort();
          resolve();
        }, CLEANUP_WAIT_TIMEOUT_MS);
      }),
    ]);
    return !timedOut;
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
    if (!(await isAppReachable())) {
      return;
    }
    if (!manualAttemptRequested && _isAutomaticReloadHeld()) {
      return;
    }
    if (!(await _waitForCleanup())) {
      if (!manualAttemptRequested || !(await isAppReachable())) {
        return;
      }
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
  if (!saveTryCount(tryCount)) {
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
  resumedWait.stop();
  const tryCount = activeTryCount ?? readSavedWait()?.tryCount ?? 0;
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
  const result = await probeMainTable();
  if (result.kind === "missing") {
    throw result.error;
  }
}

async function _checkForUpdate(): Promise<void> {
  try {
    await _assertNotUpdating();
  } catch (error) {
    _reportError(error);
  }
}

function _tryAgain(): void {
  resumedWait.stop();
  activeTryCount = 1;
  saveTryCount(1);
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
  resume: resumedWait.resume,
  /** Starts a new round of tries, beginning now. */
  tryAgain: _tryAgain,
  /**
   * Runs `callback` now, or, when this page load is itself one of the tries,
   * once a full interval passes without the update being noticed again.
   * Installing the app's offline copy goes through this, so that a waiting tab
   * does not download the whole app again on every try.
   */
  runOnceOver: resumedWait.runOnceOver,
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
