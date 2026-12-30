/** How often a running job writes a heartbeat. */
export const HEARTBEAT_INTERVAL_MS = 15_000;

/**
 * How often an idle server looks for work. A claim also picks up a job whose
 * heartbeat went stale, so this retries a failed attempt within a few minutes
 * while the server is still up.
 */
export const IDLE_POLL_INTERVAL_MS = 30_000;

/** Claims a job gets before it is given up. Matches the claim function. */
export const MAX_JOB_ATTEMPTS = 3;

/**
 * Maximum time a handler may run without a successful `reportProgress` or
 * `saveState` write before the work loop aborts it for inactivity (35 minutes).
 */
export const HANDLER_INACTIVITY_TIMEOUT_MS = 35 * 60 * 1_000;

/**
 * Bounded cleanup grace given to a handler after its run signal aborts before
 * the work loop stops waiting on it and moves on. Fits well inside the
 * 25-second forced-exit budget.
 */
export const UNRESPONSIVE_HANDLER_GRACE_MS = 5_000;

/** Maximum attempts for claim-fenced `finish` and `release` writes. */
export const FINISH_MAX_ATTEMPTS = 3;

/** Base delay in milliseconds before retrying a failed settlement write. */
export const FINISH_RETRY_BASE_DELAY_MS = 250;

/**
 * Maximum time the work loop waits for an in-flight `claimNext` call to
 * settle, including during shutdown, leaving margin inside the 25-second
 * forced-exit budget for `SETTLEMENT_TIMEOUT_MS` release retries.
 */
export const CLAIM_NEXT_TIMEOUT_MS = 5_000;

/**
 * Overall time budget for settling a claimed job (`finish` or `release`),
 * including retries, so settlement completes within the 25-second shutdown
 * forced-exit budget after an unresponsive grace window.
 */
export const SETTLEMENT_TIMEOUT_MS = 15_000;
