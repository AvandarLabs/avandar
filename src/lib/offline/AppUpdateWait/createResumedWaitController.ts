import { probeMainTable } from "@/lib/offline/AppUpdateWait/probeMainTable";
import {
  readSavedWait,
  saveTryCount,
  SAVED_WAIT_KEY,
} from "@/lib/offline/AppUpdateWait/savedWait";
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

function stopController(ctx: ControllerContext): void {
  clearTimeout(ctx.resumeRetryTimer);
  ctx.resumeRetryTimer = undefined;
  if (ctx.resumeOnlineListenerAttached) {
    window.removeEventListener("online", ctx.onResumeOnline);
    ctx.resumeOnlineListenerAttached = false;
  }
  clearTimeout(ctx.runOnceOverTimer);
  ctx.runOnceOverTimer = undefined;
  ctx.runOnceOverCallbacks.clear();
}

function flushRunOnceOverIfReady(ctx: ControllerContext): void {
  if (
    ctx.options.getStatus() !== "idle" ||
    !ctx.runOnceOverWindowElapsed ||
    ctx.resumeState !== "confirmed"
  ) {
    return;
  }
  try {
    sessionStorage.removeItem(SAVED_WAIT_KEY);
  } catch {
    // It expires by its age.
  }
  ctx.runOnceOverWindowElapsed = false;
  ctx.options.setActiveTryCount(undefined);
  ctx.resumeState = "unstarted";
  const callbacks = [...ctx.runOnceOverCallbacks];
  ctx.runOnceOverCallbacks.clear();
  callbacks.forEach((callback) => {
    callback();
  });
}

function ensureMinuteSchedule(ctx: ControllerContext): void {
  if (
    ctx.resumeRetryTimer !== undefined ||
    (ctx.options.getActiveTryCount() ?? 0) >= ctx.options.maxTryCount
  ) {
    return;
  }
  ctx.resumeRetryTimer = setTimeout(() => {
    onResumeMinuteTick(ctx);
  }, ctx.options.tryIntervalMs);
}

function onResumeMinuteTick(ctx: ControllerContext): void {
  ctx.resumeRetryTimer = undefined;
  if (
    ctx.options.getStatus() !== "idle" ||
    !isAppUpdateWaitEnabled() ||
    ctx.resumeState === "confirmed"
  ) {
    return;
  }
  const nextCount =
    (ctx.options.getActiveTryCount() ?? readSavedWait()?.tryCount ?? 0) + 1;
  ctx.options.setActiveTryCount(nextCount);
  saveTryCount(nextCount);
  ensureMinuteSchedule(ctx);
  void runResumedProbe(ctx);
}

function onPresentProbe(ctx: ControllerContext): void {
  ctx.resumeState = "confirmed";
  clearTimeout(ctx.resumeRetryTimer);
  ctx.resumeRetryTimer = undefined;
  window.removeEventListener("online", ctx.onResumeOnline);
  ctx.resumeOnlineListenerAttached = false;
  if (ctx.runOnceOverCallbacks.size === 0) {
    ctx.options.setActiveTryCount(undefined);
  }
  flushRunOnceOverIfReady(ctx);
}

function onInconclusiveProbe(ctx: ControllerContext): void {
  ctx.resumeState = "inconclusive";
  saveTryCount(
    ctx.options.getActiveTryCount() ?? readSavedWait()?.tryCount ?? 0,
  );
  if ((ctx.options.getActiveTryCount() ?? 0) >= ctx.options.maxTryCount) {
    stopController(ctx);
    ctx.options.onExhausted();
    return;
  }
  if (!ctx.resumeOnlineListenerAttached) {
    window.addEventListener("online", ctx.onResumeOnline);
    ctx.resumeOnlineListenerAttached = true;
  }
  ensureMinuteSchedule(ctx);
}

async function runResumedProbe(ctx: ControllerContext): Promise<void> {
  if (
    ctx.options.getStatus() !== "idle" ||
    !isAppUpdateWaitEnabled() ||
    ctx.resumeCheckInProgress
  ) {
    return;
  }
  ctx.resumeCheckInProgress = true;
  let result: Awaited<ReturnType<typeof probeMainTable>>;
  try {
    result = await probeMainTable();
  } finally {
    ctx.resumeCheckInProgress = false;
  }
  if (ctx.options.getStatus() !== "idle") {
    stopController(ctx);
    return;
  }
  if (result.kind === "missing") {
    ctx.options.onMissingTable(result.error);
  } else if (result.kind === "present") {
    onPresentProbe(ctx);
  } else {
    onInconclusiveProbe(ctx);
  }
}

function resumeController(ctx: ControllerContext): void {
  if (
    !isAppUpdateWaitEnabled() ||
    ctx.options.getStatus() !== "idle" ||
    ctx.resumeState !== "unstarted"
  ) {
    return;
  }
  const savedWait = readSavedWait();
  if (savedWait === undefined) {
    return;
  }
  ctx.options.setActiveTryCount(savedWait.tryCount);
  ctx.resumeState = "checking";
  ensureMinuteSchedule(ctx);
  void runResumedProbe(ctx);
}

function runOnceOverController({
  ctx,
  callback,
}: Readonly<{
  ctx: ControllerContext;
  callback: () => void;
}>): void {
  if (!isAppUpdateWaitEnabled()) {
    callback();
    return;
  }
  if (ctx.options.getStatus() !== "idle") {
    return;
  }
  resumeController(ctx);
  if (ctx.resumeState === "unstarted") {
    callback();
    return;
  }
  ctx.runOnceOverCallbacks.add(callback);
  if (ctx.runOnceOverWindowElapsed) {
    flushRunOnceOverIfReady(ctx);
    return;
  }
  ctx.runOnceOverTimer ??= setTimeout(() => {
    ctx.runOnceOverWindowElapsed = true;
    ctx.runOnceOverTimer = undefined;
    flushRunOnceOverIfReady(ctx);
  }, ctx.options.tryIntervalMs);
}

/** Coordinates AppUpdateWait's resumed probes and deferred registration. */
export function createResumedWaitController(
  options: Readonly<Options>,
): ResumedWaitController {
  const ctx: ControllerContext = {
    options,
    resumeState: "unstarted",
    resumeRetryTimer: undefined,
    resumeCheckInProgress: false,
    resumeOnlineListenerAttached: false,
    runOnceOverCallbacks: new Set<() => void>(),
    runOnceOverTimer: undefined,
    runOnceOverWindowElapsed: false,
    onResumeOnline: () => {
      void runResumedProbe(ctx);
    },
  };

  return {
    resume: () => {
      resumeController(ctx);
    },
    runOnceOver: (callback: () => void) => {
      runOnceOverController({ ctx, callback });
    },
    stop: () => {
      stopController(ctx);
    },
  };
}
