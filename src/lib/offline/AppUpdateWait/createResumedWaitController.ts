import { match } from "ts-pattern";
import { probeMainTable } from "@/lib/offline/AppUpdateWait/probeMainTable";
import { SavedWait } from "@/lib/offline/AppUpdateWait/SavedWait";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";
import type { AppUpdateWaitStatus } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

type Options = {
  getStatus: () => AppUpdateWaitStatus;
  getActiveTryCount: () => number | undefined;
  setActiveTryCount: (count: number | undefined) => void;
  onMissingTable: (error: unknown) => void;
  onExhausted: () => void;
  tryIntervalMs: number;
  maxTryCount: number;
};

/** Controller for resumed update wait probes and deferred callbacks. */
export type ResumedWaitController = {
  resume: () => void;
  runOnceOver: (callback: () => void) => void;
  stop: () => void;
};

type ResumeState = "unstarted" | "checking" | "inconclusive" | "confirmed";

type ControllerContext = {
  options: Readonly<Options>;
  resumeState: ResumeState;
  resumeRetryTimer: ReturnType<typeof setTimeout> | undefined;
  resumeCheckInProgress: boolean;
  resumeOnlineListenerAttached: boolean;
  runOnceOverCallbacks: Set<() => void>;
  runOnceOverTimer: ReturnType<typeof setTimeout> | undefined;
  runOnceOverWindowElapsed: boolean;
  onResumeOnline: () => void;
};

function _stopController(context: ControllerContext): void {
  clearTimeout(context.resumeRetryTimer);
  context.resumeRetryTimer = undefined;
  if (context.resumeOnlineListenerAttached) {
    window.removeEventListener("online", context.onResumeOnline);
    context.resumeOnlineListenerAttached = false;
  }
  clearTimeout(context.runOnceOverTimer);
  context.runOnceOverTimer = undefined;
  context.runOnceOverCallbacks.clear();
}

function _flushRunOnceOverIfReady(context: ControllerContext): void {
  if (
    context.options.getStatus() !== "idle" ||
    !context.runOnceOverWindowElapsed ||
    context.resumeState !== "confirmed"
  ) {
    return;
  }
  try {
    sessionStorage.removeItem(SavedWait.KEY);
  } catch {
    // It expires by its age.
  }
  context.runOnceOverWindowElapsed = false;
  context.options.setActiveTryCount(undefined);
  context.resumeState = "unstarted";
  const callbacks = [...context.runOnceOverCallbacks];
  context.runOnceOverCallbacks.clear();
  callbacks.forEach((callback) => {
    callback();
  });
}

function _ensureMinuteSchedule(context: ControllerContext): void {
  if (
    context.resumeRetryTimer !== undefined ||
    (context.options.getActiveTryCount() ?? 0) >= context.options.maxTryCount
  ) {
    return;
  }
  context.resumeRetryTimer = setTimeout(() => {
    _onResumeMinuteTick(context);
  }, context.options.tryIntervalMs);
}

function _onResumeMinuteTick(context: ControllerContext): void {
  context.resumeRetryTimer = undefined;
  if (
    context.options.getStatus() !== "idle" ||
    !isAppUpdateWaitEnabled() ||
    context.resumeState === "confirmed"
  ) {
    return;
  }
  const nextCount =
    (context.options.getActiveTryCount() ?? SavedWait.read()?.tryCount ?? 0) +
    1;
  context.options.setActiveTryCount(nextCount);
  SavedWait.saveTryCount(nextCount);
  _ensureMinuteSchedule(context);
  void _runResumedProbe(context);
}

function _onPresentProbe(context: ControllerContext): void {
  context.resumeState = "confirmed";
  clearTimeout(context.resumeRetryTimer);
  context.resumeRetryTimer = undefined;
  window.removeEventListener("online", context.onResumeOnline);
  context.resumeOnlineListenerAttached = false;
  if (context.runOnceOverCallbacks.size === 0) {
    context.options.setActiveTryCount(undefined);
  }
  _flushRunOnceOverIfReady(context);
}

function _onInconclusiveProbe(context: ControllerContext): void {
  context.resumeState = "inconclusive";
  SavedWait.saveTryCount(
    context.options.getActiveTryCount() ?? SavedWait.read()?.tryCount ?? 0,
  );
  if (
    (context.options.getActiveTryCount() ?? 0) >= context.options.maxTryCount
  ) {
    _stopController(context);
    context.options.onExhausted();
    return;
  }
  if (!context.resumeOnlineListenerAttached) {
    window.addEventListener("online", context.onResumeOnline);
    context.resumeOnlineListenerAttached = true;
  }
  _ensureMinuteSchedule(context);
}

async function _runResumedProbe(context: ControllerContext): Promise<void> {
  if (
    context.options.getStatus() !== "idle" ||
    !isAppUpdateWaitEnabled() ||
    context.resumeCheckInProgress
  ) {
    return;
  }
  context.resumeCheckInProgress = true;
  let result: Awaited<ReturnType<typeof probeMainTable>>;
  try {
    result = await probeMainTable();
  } finally {
    context.resumeCheckInProgress = false;
  }
  if (context.options.getStatus() !== "idle") {
    _stopController(context);
    return;
  }
  match(result)
    .with({ kind: "missing" }, ({ error }) => {
      context.options.onMissingTable(error);
    })
    .with({ kind: "present" }, () => {
      _onPresentProbe(context);
    })
    .with({ kind: "inconclusive" }, () => {
      _onInconclusiveProbe(context);
    })
    .exhaustive();
}

function _resumeController(context: ControllerContext): void {
  if (
    !isAppUpdateWaitEnabled() ||
    context.options.getStatus() !== "idle" ||
    context.resumeState !== "unstarted"
  ) {
    return;
  }
  const savedWait = SavedWait.read();
  if (savedWait === undefined) {
    return;
  }
  context.options.setActiveTryCount(savedWait.tryCount);
  context.resumeState = "checking";
  _ensureMinuteSchedule(context);
  void _runResumedProbe(context);
}

function _runOnceOverController({
  context,
  callback,
}: Readonly<{
  context: ControllerContext;
  callback: () => void;
}>): void {
  if (!isAppUpdateWaitEnabled()) {
    callback();
    return;
  }
  if (context.options.getStatus() !== "idle") {
    return;
  }
  _resumeController(context);
  if (context.resumeState === "unstarted") {
    callback();
    return;
  }
  context.runOnceOverCallbacks.add(callback);
  if (context.runOnceOverWindowElapsed) {
    _flushRunOnceOverIfReady(context);
    return;
  }
  context.runOnceOverTimer ??= setTimeout(() => {
    context.runOnceOverWindowElapsed = true;
    context.runOnceOverTimer = undefined;
    _flushRunOnceOverIfReady(context);
  }, context.options.tryIntervalMs);
}

/** Coordinates AppUpdateWait's resumed probes and deferred registration. */
export function createResumedWaitController(
  options: Readonly<Options>,
): ResumedWaitController {
  const context: ControllerContext = {
    options,
    resumeState: "unstarted",
    resumeRetryTimer: undefined,
    resumeCheckInProgress: false,
    resumeOnlineListenerAttached: false,
    runOnceOverCallbacks: new Set<() => void>(),
    runOnceOverTimer: undefined,
    runOnceOverWindowElapsed: false,
    onResumeOnline: () => {
      void _runResumedProbe(context);
    },
  };

  return {
    resume: () => {
      _resumeController(context);
    },
    runOnceOver: (callback: () => void) => {
      _runOnceOverController({ context, callback });
    },
    stop: () => {
      _stopController(context);
    },
  };
}
