import { BackgroundJobClient } from "./BackgroundJobClient";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

/**
 * Query metadata that opts every background job TanStack Query observer out of
 * IndexedDB persistence so job progress never survives across reloads or
 * sessions.
 */
export const BACKGROUND_JOB_QUERY_META: Readonly<{ persist: false }> =
  Object.freeze({ persist: false });

function _normalizeScope(scope: Readonly<JobScope>): JobScope {
  if (scope.platform === "desktop") {
    return Object.freeze({
      platform: "desktop",
      userId: scope.userId,
      generation: scope.generation === 0 ? 0 : scope.generation,
      mainGeneration: scope.mainGeneration === 0 ? 0 : scope.mainGeneration,
    });
  }
  return Object.freeze({
    platform: "web",
    userId: scope.userId,
    generation: scope.generation === 0 ? 0 : scope.generation,
  });
}

/**
 * Scoped, immutable, serializable TanStack Query key builders for
 * `BackgroundJobClient` reads. Keys isolate cache entries by platform, user,
 * and session generation without carrying tokens, emails, or pause/resume
 * revisions so same-session pauses keep ownership while new generations never
 * collide.
 */
export const BackgroundJobKeys = {
  /** Cache prefix matching every background job query owned by `scope`. */
  scope: (
    scope: Readonly<JobScope>,
  ): readonly ["BackgroundJobClient", JobScope] => {
    return Object.freeze([
      BackgroundJobClient.getClientName(),
      _normalizeScope(scope),
    ] as const);
  },

  /** Cache key for reading one background job by ID within `scope`. */
  byId: (
    scope: Readonly<JobScope>,
    jobId: BackgroundJob.Id,
  ): readonly [
    "BackgroundJobClient",
    JobScope,
    "getById",
    Readonly<{ jobId: BackgroundJob.Id }>,
  ] => {
    return Object.freeze([
      BackgroundJobClient.getClientName(),
      _normalizeScope(scope),
      "getById",
      Object.freeze({ jobId }),
    ] as const);
  },

  /** Cache key for the signed-in user's unfinished jobs within `scope`. */
  unfinished: (
    scope: Readonly<JobScope>,
  ): readonly [
    "BackgroundJobClient",
    JobScope,
    "getUnfinishedForCurrentUser",
  ] => {
    return Object.freeze([
      BackgroundJobClient.getClientName(),
      _normalizeScope(scope),
      "getUnfinishedForCurrentUser",
    ] as const);
  },
};
