import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";

/**
 * Formats a startup failure for stderr logging without echoing secret values
 * or arbitrary error messages. Preserves variable names only for typed
 * `JobServerEnvError` instances.
 *
 * Called by the job server entrypoint when startup rejects.
 */
export function describeStartupError(error: unknown): Record<string, unknown> {
  const details = describeErrorForLog(error);
  if (error instanceof JobServerEnvError) {
    return {
      ...details,
      variableNames: [...error.variableNames],
      msg: error.message,
    };
  }
  return { ...details, msg: "The job server failed to start." };
}
