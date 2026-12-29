import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

/** Active polling interval in milliseconds for queued or running jobs. */
export const BACKGROUND_JOB_POLL_INTERVAL_MS = 2_000 as const;

/**
 * Heartbeat age threshold in milliseconds strictly above which a running job
 * qualifies for a server wake.
 */
export const BACKGROUND_JOB_STALE_HEARTBEAT_MS = 60_000 as const;

/**
 * Minimum cooldown in milliseconds between wake attempts for one scoped run.
 */
export const BACKGROUND_JOB_WAKE_COOLDOWN_MS = 30_000 as const;

function _isActive(job: Readonly<BackgroundJob.T> | undefined): boolean {
  return (
    job !== undefined && (job.status === "queued" || job.status === "running")
  );
}

function _isHeartbeatStale(options: {
  heartbeatAt: string | undefined;
  now: number;
}): boolean {
  const { heartbeatAt, now } = options;
  if (heartbeatAt === undefined) {
    return true;
  }
  const heartbeatMs = Date.parse(heartbeatAt);
  if (!Number.isFinite(heartbeatMs)) {
    return true;
  }
  return now - heartbeatMs > BACKGROUND_JOB_STALE_HEARTBEAT_MS;
}

function _shouldWake(
  options: Readonly<{
    job: Readonly<BackgroundJob.T> | undefined;
    now: number;
    lastWokenAt?: number;
    isCancelling?: boolean;
  }>,
): boolean {
  const { job, now, lastWokenAt, isCancelling = false } = options;
  if (job === undefined || !_isActive(job) || isCancelling) {
    return false;
  }
  if (!Number.isFinite(now)) {
    return false;
  }
  if (
    lastWokenAt !== undefined &&
    (!Number.isFinite(lastWokenAt) ||
      now - lastWokenAt < BACKGROUND_JOB_WAKE_COOLDOWN_MS)
  ) {
    return false;
  }
  if (job.status === "queued") {
    return true;
  }
  return _isHeartbeatStale({ heartbeatAt: job.heartbeatAt, now });
}

/**
 * Pure polling-cadence and heartbeat-recovery predicates for background jobs.
 *
 * Used by `WatchedBackgroundJobsStore` and background job hooks to decide
 * whether a job keeps polling and when a queued or stalled running job
 * qualifies for a server wake while leaving reclaim and attempt limits to the
 * job server.
 */
export const BackgroundJobPolling = {
  /** Reports whether `job` is still queued or running. */
  isActive: _isActive,

  /** Returns `2000` for active jobs and `false` for terminal or absent rows. */
  getPollInterval: (
    job: Readonly<BackgroundJob.T> | undefined,
  ): 2000 | false => {
    return _isActive(job) ? BACKGROUND_JOB_POLL_INTERVAL_MS : false;
  },

  /** Reports whether a confirmed active job qualifies for a wake at `now`. */
  shouldWake: _shouldWake,
};
