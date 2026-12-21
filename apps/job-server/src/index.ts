import { createIdleExitTimer } from "@job-server/createIdleExitTimer/createIdleExitTimer";
import { createJobServer } from "@job-server/createJobServer/createJobServer";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { JOB_HANDLER_FACTORIES } from "@job-server/jobHandlers/jobHandlers";
import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore";
import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { readJobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";
import { createJobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import type { IdleExitTimer } from "@job-server/createIdleExitTimer/createIdleExitTimer";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import type { FastifyInstance } from "fastify";

/**
 * How long shutdown waits for the running job before exiting anyway. Below
 * the 30 seconds Fly waits between SIGTERM and SIGKILL.
 */
const FORCED_EXIT_MS = 25_000;

type ShutdownParts = {
  app: FastifyInstance;
  workLoop: WorkLoop;
  idleExitTimer: IdleExitTimer;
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

/**
 * Stops claiming, lets the running job release itself, closes the server,
 * and exits with code 0 on clean shutdown (which leaves a Fly machine
 * stopped) or code 1 if shutdown fails or times out.
 */
async function _shutdown(
  options: Readonly<ShutdownParts & { reason: string }>,
): Promise<void> {
  options.app.log.info({ reason: options.reason }, "Shutting down.");
  options.idleExitTimer.cancel();
  const forcedExitTimer = setTimeout(() => {
    options.app.log.error(
      { reason: options.reason },
      "The running job did not stop in time. Exiting anyway.",
    );
    process.exit(1);
  }, FORCED_EXIT_MS);
  let hasShutdownError = false;
  try {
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
    hasShutdownError = didWorkLoopFail || didAppCloseFail;
  } finally {
    clearTimeout(forcedExitTimer);
  }
  process.exit(hasShutdownError ? 1 : 0);
}

/** Returns a shutdown that runs once, however many times it is called. */
function _createShutdown(
  parts: Readonly<ShutdownParts>,
): (reason: string) => Promise<void> {
  let shutdownPromise: Promise<void> | undefined;
  return (reason) => {
    shutdownPromise ??= _shutdown({ ...parts, reason });
    return shutdownPromise;
  };
}

function _describeStartupError(error: unknown): Record<string, string> {
  const details = describeErrorForLog(error);
  if (
    error instanceof Error &&
    error.message.startsWith(
      "The job server cannot start. Missing or invalid environment variables: ",
    )
  ) {
    return { ...details, msg: error.message };
  }
  return { ...details, msg: "The job server failed to start." };
}

async function _main(): Promise<void> {
  const env = readJobServerEnv(process.env);
  const supabaseAdminClient = createJobServerSupabaseClient(env);
  const app = createJobServer({
    jobServerSecret: env.jobServerSecret,
    isLoggingEnabled: true,
    // `workLoop` is created below. The route only runs after `listen`.
    onWake: () => {
      workLoop.wake();
    },
  });
  const handlerRegistry = createJobHandlerRegistry(
    JOB_HANDLER_FACTORIES.map((createJobHandler) => {
      return createJobHandler({ env, supabaseAdminClient, logger: app.log });
    }),
  );
  const idleExitTimer = createIdleExitTimer({
    idleExitMs: env.idleExitMs,
    onIdleExit: () => {
      void shutdown("idle");
    },
  });
  const workLoop = createWorkLoop({
    jobStore: createSupabaseJobStore(supabaseAdminClient),
    handlerRegistry,
    logger: app.log,
    onBusy: idleExitTimer.markBusy,
    onIdle: idleExitTimer.markIdle,
  });
  const shutdown = _createShutdown({ app, workLoop, idleExitTimer });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  await app.listen({ host: "0.0.0.0", port: env.port });
  workLoop.start();
}

void _main().catch((error: unknown) => {
  process.stderr.write(`${JSON.stringify(_describeStartupError(error))}\n`);
  process.exit(1);
});
