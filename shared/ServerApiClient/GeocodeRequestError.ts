/**
 * Gives address search consumers the status and optional retry delay, such as
 * when showing how long to wait before retrying a rate-limited search.
 */
export class GeocodeRequestError extends Error {
  /** HTTP status, or 0 when the transport fails before receiving a response. */
  readonly status: number;
  /** Retry delay in whole seconds, supplied only for a rate-limited search. */
  readonly retryAfterSeconds?: number;

  constructor(status: number, retryAfterSeconds?: number) {
    super("Address search failed.");
    this.name = "GeocodeRequestError";
    this.status = status;
    if (
      status === 429 &&
      retryAfterSeconds !== undefined &&
      Number.isSafeInteger(retryAfterSeconds) &&
      retryAfterSeconds >= 0
    ) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }

  /** Builds a safe error from response metadata. */
  static fromResponse(response: Response): GeocodeRequestError {
    // The edge exposes Retry-After in whole seconds.
    const header = response.headers.get("Retry-After");
    const delay =
      header !== null && /^\d+$/.test(header) ? Number(header) : undefined;
    return new GeocodeRequestError(response.status, delay);
  }
}
