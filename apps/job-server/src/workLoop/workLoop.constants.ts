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
