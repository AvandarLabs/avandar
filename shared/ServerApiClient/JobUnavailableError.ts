/** Categorized reason why a background job request was not admitted. */
export type JobUnavailableReason = "stale" | "unavailable";

/**
 * Thrown when a background job wake call cannot be admitted or published
 * because the captured session ticket is stale, unavailable, offline, or
 * missing the desktop bridge. Carries no HTTP `status` so callers never
 * confuse rejected admission with a fabricated HTTP 503.
 */
export class JobUnavailableError extends Error {
  /** Distinguishes superseded tickets (`stale`) from unavailable sessions. */
  readonly reason: JobUnavailableReason;

  constructor(reason: JobUnavailableReason) {
    super(
      reason === "stale"
        ? "Session is no longer current."
        : "Session is unavailable.",
    );
    this.name = "JobUnavailableError";
    this.reason = reason;
  }
}
