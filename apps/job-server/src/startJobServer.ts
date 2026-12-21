import { createJobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { JOB_HANDLER_FACTORIES } from "@job-server/jobHandlers/jobHandlers";
import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { describeStartupError } from "@job-server/logging/describeStartupError/describeStartupError";
import { readJobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";
import { createJobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";

async function _main(): Promise<void> {
  const env = readJobServerEnv(process.env);
  const supabaseAdminClient = createJobServerSupabaseClient(env);
  const runtime = createJobServerRuntime({
    jobServerSecret: env.jobServerSecret,
    idleExitMs: env.idleExitMs,
    isLoggingEnabled: true,
    jobStore: createSupabaseJobStore({ supabaseAdminClient }),
    createHandlerRegistry: (logger) => {
      return createJobHandlerRegistry(
        JOB_HANDLER_FACTORIES.map((createJobHandler) => {
          return createJobHandler({ env, supabaseAdminClient, logger });
        }),
      );
    },
    onExit: (exitCode) => {
      process.exit(exitCode);
    },
  });
  process.on("SIGTERM", () => {
    void runtime.shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void runtime.shutdown("SIGINT");
  });
  await runtime.app.listen({ host: "0.0.0.0", port: env.port });
  runtime.start();
}

void _main().catch((error: unknown) => {
  process.stderr.write(`${JSON.stringify(describeStartupError(error))}\n`);
  process.exit(1);
});
