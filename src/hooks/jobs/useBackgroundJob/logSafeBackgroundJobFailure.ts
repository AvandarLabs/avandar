import { JobUnavailableError, JobWakeError } from "$/ServerApiClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { Logger } from "@/utils/Logger";

/**
 * Logs a failure that the UI explains with its own message, passing only
 * sanitized error types through and a fixed diagnostic for anything else.
 *
 * Called by `BackgroundJobReadExecHelpers` when a progress read fails and by
 * `BackgroundJobCancelHelpers` when a cancel request fails.
 */
export function logSafeBackgroundJobFailure(
  options: Readonly<{ caught: unknown; devMsg: string }>,
): void {
  const { caught, devMsg } = options;
  if (
    caught instanceof BackgroundJobClientError ||
    caught instanceof JobUnavailableError ||
    caught instanceof JobWakeError
  ) {
    Logger.error(caught, { devMsg });
    return;
  }
  // Other errors can carry server responses, URLs, or customer text, so only
  // a fixed diagnostic is logged for them.
  Logger.error(devMsg, { errorType: "unrecognized" });
}
