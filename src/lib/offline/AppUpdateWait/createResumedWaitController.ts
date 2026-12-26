import type { AppUpdateWaitStatus } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { probeMainTable } from "@/lib/offline/AppUpdateWait/probeMainTable";
import { readSavedWait, saveTryCount, SAVED_WAIT_KEY } from "@/lib/offline/AppUpdateWait/savedWait";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";

type Options = { getStatus: () => AppUpdateWaitStatus; getActiveTryCount: () => number | undefined; setActiveTryCount: (count: number | undefined) => void; onMissingTable: (error: unknown) => void; onExhausted: () => void; tryIntervalMs: number; maxTryCount: number };

/** Coordinates AppUpdateWait's resumed probes and deferred registration. */
export function createResumedWaitController(options: Readonly<Options>) {
type ResumeState = "unstarted" | "checking" | "inconclusive" | "confirmed";
let resumeState: ResumeState = "unstarted";
let resumeRetryTimer: ReturnType<typeof setTimeout> | undefined;
let resumeCheckInProgress = false;
let resumeOnlineListenerAttached = false;
const runOnceOverCallbacks = new Set<() => void>();
let runOnceOverTimer: ReturnType<typeof setTimeout> | undefined;
let runOnceOverWindowElapsed = false;

function stop(): void {
  clearTimeout(resumeRetryTimer);
  resumeRetryTimer = undefined;
  if (resumeOnlineListenerAttached) {
    window.removeEventListener("online", _onResumeOnline);
    resumeOnlineListenerAttached = false;
  }
  clearTimeout(runOnceOverTimer);
  runOnceOverTimer = undefined;
  runOnceOverCallbacks.clear();
}

function _flushRunOnceOverIfReady(): void {
  if (
    options.getStatus() !== "idle" ||
    !runOnceOverWindowElapsed ||
    (resumeState !== "unstarted" && resumeState !== "confirmed")
  ) {
    return;
  }
  try {
    sessionStorage.removeItem(SAVED_WAIT_KEY);
  } catch {
    // It expires by its age.
  }
  runOnceOverWindowElapsed = false;
  options.setActiveTryCount(undefined);
  resumeState = "unstarted";
  const callbacks = [...runOnceOverCallbacks];
  runOnceOverCallbacks.clear();
  callbacks.forEach((callback) => {
    callback();
  });
}

function _onResumeOnline(): void {
  void _runResumedProbe();
}

function _ensureMinuteSchedule(): void {
  if (resumeRetryTimer !== undefined || (options.getActiveTryCount() ?? 0) >= options.maxTryCount) {
    return;
  }
  resumeRetryTimer = setTimeout(_onResumeMinuteTick, options.tryIntervalMs);
}

function _onResumeMinuteTick(): void {
  resumeRetryTimer = undefined;
  if (options.getStatus() !== "idle" || !isAppUpdateWaitEnabled() || resumeState === "confirmed") {
    return;
  }
  const nextCount = (options.getActiveTryCount() ?? readSavedWait()?.tryCount ?? 0) + 1;
  options.setActiveTryCount(nextCount);
  saveTryCount(nextCount);
  _ensureMinuteSchedule();
  void _runResumedProbe();
}

async function _runResumedProbe(): Promise<void> {
  if (options.getStatus() !== "idle" || !isAppUpdateWaitEnabled() || resumeCheckInProgress) {
    return;
  }
  resumeCheckInProgress = true;
  let result: Awaited<ReturnType<typeof probeMainTable>>;
  try {
    result = await probeMainTable();
  } finally {
    resumeCheckInProgress = false;
  }
  if (options.getStatus() !== "idle") {
    stop();
    return;
  }
  if (result.kind === "missing") {
    options.onMissingTable(result.error);
  } else if (result.kind === "present") {
    resumeState = "confirmed";
    clearTimeout(resumeRetryTimer);
    resumeRetryTimer = undefined;
    window.removeEventListener("online", _onResumeOnline);
    resumeOnlineListenerAttached = false;
    if (runOnceOverCallbacks.size === 0) { options.setActiveTryCount(undefined); }
    _flushRunOnceOverIfReady();
  } else {
    resumeState = "inconclusive";
    saveTryCount(options.getActiveTryCount() ?? readSavedWait()?.tryCount ?? 0);
    if ((options.getActiveTryCount() ?? 0) >= options.maxTryCount) {
      stop();
      options.onExhausted();
      return;
    }
    if (!resumeOnlineListenerAttached) {
      window.addEventListener("online", _onResumeOnline);
      resumeOnlineListenerAttached = true;
    }
    _ensureMinuteSchedule();
  }
}

function _resume(): void {
  if (
    !isAppUpdateWaitEnabled() ||
    options.getStatus() !== "idle" ||
    resumeState !== "unstarted"
  ) {
    return;
  }
  const savedWait = readSavedWait();
  if (savedWait === undefined) {
    return;
  }
  options.setActiveTryCount(savedWait.tryCount);
  resumeState = "checking";
  _ensureMinuteSchedule();
  void _runResumedProbe();
}

function _runOnceOver(callback: () => void): void {
  if (!isAppUpdateWaitEnabled() || readSavedWait() === undefined) {
    callback();
    return;
  }
  runOnceOverCallbacks.add(callback);
  if (runOnceOverWindowElapsed) {
    _flushRunOnceOverIfReady();
    return;
  }
  runOnceOverTimer ??= setTimeout(() => {
    runOnceOverWindowElapsed = true;
    runOnceOverTimer = undefined;
    _flushRunOnceOverIfReady();
  }, options.tryIntervalMs);
}


return { resume: _resume, runOnceOver: _runOnceOver, stop };
}
