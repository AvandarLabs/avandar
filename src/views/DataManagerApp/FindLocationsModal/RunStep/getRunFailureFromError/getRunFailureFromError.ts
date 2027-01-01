import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import type { GeocodeStartRefusal } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";

/**
 * Why pressing "Find locations" did not lead to a run that is known to have
 * started. The flow picks its message from `kind`.
 *
 * - Every `GeocodeStartRefusal` means nothing started. For
 *   `session_refreshed` the person is still signed in and can press again.
 * - `not_set_up`: the server has no way to find locations. The run it had
 *   accepted was cancelled.
 * - `unknown`: a run may have started. Never offer this as a plain failure to
 *   retry, and never ask for a new sign-in because of it. The running jobs
 *   show that run only when `didRefreshRunningJobs` is true. While it is
 *   false, refresh them successfully before letting the person start again.
 */
export type RunFailure =
  | GeocodeStartRefusal
  | { kind: "not_set_up" }
  | { kind: "unknown"; didRefreshRunningJobs: boolean };

/**
 * Gets the reason a start request failed from what it threw. Only the
 * client's own refusal proves that nothing started, so every other error,
 * including one that carries a familiar hint or status, is `unknown`. The
 * error alone says nothing about the running jobs, so they count as not
 * refreshed.
 */
export function getRunFailureFromError(error: unknown): RunFailure {
  return error instanceof GeocodeStartRefusedError
    ? error.refusal
    : { kind: "unknown", didRefreshRunningJobs: false };
}
