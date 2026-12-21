import { createIdleExitTimer } from "@job-server/createIdleExitTimer/createIdleExitTimer";
import { createJobServer } from "@job-server/createJobServer/createJobServer";
import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import type { IdleExitTimer } from "@job-server/createIdleExitTimer/createIdleExitTimer";
import type { JobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import type { JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import type { FastifyInstance, FastifyLoggerOptions } from "fastify";

/**
 * How long shutdown waits for the running job before exiting anyway. Below
 * the 30 seconds Fly waits between SIGTERM and SIGKILL.
 */
export const FORCED_EXIT_MS = 25_000;

/**
 * Wired job server runtime combining the HTTP app, work loop, idle exit timer,
 * and coalesced shutdown handler. Returned by `createJobServerRuntime` for
 * the process entrypoint and real-wiring lifecycle tests.
 */
export type JobServerRuntime = {
  app: FastifyInstance;
  workLoop: WorkLoop;
  idleExitTimer: IdleExitTimer;
  /** Starts draining the queue and enables idle exit tracking. */
  start: () => void;
  /**
   * Stops claiming, settles the active job, closes the HTTP server, reports
   * the exit code via `onExit`, and resolves to that exit code. Coalesces
   * repeated calls into one run.
   */
  shutdown: (reason: string) => Promise<number>;
};

type JobServerRuntimeOptions = {
  jobServerSecret: string;
  idleExitMs: number;
  isLoggingEnabled: boolean;
  jobStore: JobStore;
  createHandlerRegistry: (logger: JobServerLogger) => JobHandlerRegistry;
  onExit: (exitCode: number) => void;
  forcedExitMs?: number;
  claimTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  idlePollIntervalMs?: number;
  inactivityTimeoutMs?: number;
  unresponsiveGraceMs?: number;
  finishRetryDelayMs?: number;
  logDestination?: FastifyLoggerOptions["stream"];
};

type ShutdownParts = {
  app: FastifyInstance;
  workLoop: WorkLoop;
  idleExitTimer: IdleExitTimer;
  forcedExitMs: number;
  onExit: (exitCode: number) => void;
};

async function _runShutdownStep(
  options: Readonly<{
    run: () => Promise<void>;
    app: FastifyInstance;
    reason: string;
    failureMessage: string;
  }>,
): Promise<boolean> {
  try {
    await options.run();
    return false;
  } catch (error) {
    options.app.log.error(
      { reason: options.reason, ...describeErrorForLog(error) },
      options.failureMessage,
    );
    return true;
  }
}

async function _stopWorkLoopAndApp(
  options: Readonly<ShutdownParts & { reason: string }>,
): Promise<boolean> {
  // Start workLoop shutdown first so shutdownSignal aborts synchronously.
  const workLoopStopped = _runShutdownStep({
    run: () => {
      return options.workLoop.shutdown();
    },
    app: options.app,
    reason: options.reason,
    failureMessage: "Stopping the work loop failed during shutdown.",
  });
  const appClosed = _runShutdownStep({
    run: async () => {
      await options.app.close();
    },
    app: options.app,
    reason: options.reason,
    failureMessage: "Closing the HTTP server failed during shutdown.",
  });
  const [didWorkLoopFail, didAppCloseFail] = await Promise.all([
    workLoopStopped,
    appClosed,
  ]);
  return didWorkLoopFail || didAppCloseFail;
}

async function _shutdown(
  options: Readonly<ShutdownParts & { reason: string }>,
): Promise<number> {
  options.app.log.info({ reason: options.reason }, "Shutting down.");
  options.idleExitTimer.cancel();
  let reportedExitCode: number | undefined;
  const exitOnce = (exitCode: number) => {
    if (reportedExitCode !== undefined) {
      return;
    }
    reportedExitCode = exitCode;
    options.onExit(exitCode);
  };
  const forcedExitTimer = setTimeout(() => {
    options.app.log.error(
      { reason: options.reason },
      "The running job did not stop in time. Exiting anyway.",
    );
    exitOnce(1);
  }, options.forcedExitMs);
  let hasShutdownError = false;
  try {
    hasShutdownError = await _stopWorkLoopAndApp(options);
  } finally {
    clearTimeout(forcedExitTimer);
  }
  const exitCode = hasShutdownError ? 1 : 0;
  exitOnce(exitCode);
  return reportedExitCode ?? exitCode;
}

function _createShutdown(
  parts: Readonly<ShutdownParts>,
): (reason: string) => Promise<number> {
  let shutdownPromise: Promise<number> | undefined;
  return (reason) => {
    shutdownPromise ??= _shutdown({ ...parts, reason });
    return shutdownPromise;
  };
}

function _createRuntimeWorkLoop(
  options: Readonly<{
    runtimeOptions: Readonly<JobServerRuntimeOptions>;
    handlerRegistry: JobHandlerRegistry;
    logger: JobServerLogger;
    idleExitTimer: IdleExitTimer;
  }>,
): WorkLoop {
  const { runtimeOptions } = options;
  return createWorkLoop({
    jobStore: runtimeOptions.jobStore,
    handlerRegistry: options.handlerRegistry,
    logger: options.logger,
    onBusy: options.idleExitTimer.markBusy,
    onIdle: options.idleExitTimer.markIdle,
    claimTimeoutMs: runtimeOptions.claimTimeoutMs,
    heartbeatIntervalMs: runtimeOptions.heartbeatIntervalMs,
    idlePollIntervalMs: runtimeOptions.idlePollIntervalMs,
    inactivityTimeoutMs: runtimeOptions.inactivityTimeoutMs,
    unresponsiveGraceMs: runtimeOptions.unresponsiveGraceMs,
    finishRetryDelayMs: runtimeOptions.finishRetryDelayMs,
  });
}

/**
 * Wires `createJobServer`, `createIdleExitTimer`, `createWorkLoop`, and
 * coalesced shutdown so accepted wakes suspend idle exit, shutdown rejects
 * new wakes with 503, and settlement failures produce exit code 1.
 *
 * Use it to start a job server process with an HTTP wake endpoint, or in
 * integration tests with a fake job store.
 */
export function createJobServerRuntime(
  options: Readonly<JobServerRuntimeOptions>,
): JobServerRuntime {
  const app = createJobServer({
    jobServerSecret: options.jobServerSecret,
    isLoggingEnabled: options.isLoggingEnabled,
    logDestination: options.logDestination,
    // `workLoop` is created below before `start()` or any HTTP request runs.
    onWake: () => {
      return workLoop.wake();
    },
  });
  const idleExitTimer = createIdleExitTimer({
    idleExitMs: options.idleExitMs,
    onIdleExit: () => {
      void shutdown("idle");
    },
  });
  const workLoop = _createRuntimeWorkLoop({
    runtimeOptions: options,
    handlerRegistry: options.createHandlerRegistry(app.log),
    logger: app.log,
    idleExitTimer,
  });
  const shutdown = _createShutdown({
    app,
    workLoop,
    idleExitTimer,
    forcedExitMs: options.forcedExitMs ?? FORCED_EXIT_MS,
    onExit: options.onExit,
  });

  return {
    app,
    workLoop,
    idleExitTimer,
    start: () => {
      workLoop.start();
    },
    shutdown,
  };
}
