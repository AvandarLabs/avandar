/**
 * Gives background job wake callers a sanitized HTTP status (or 0 when
 * transport fails before receiving a response) with a fixed message that never
 * leaks response bodies, URLs, or credentials.
 */
export class JobWakeError extends Error {
  /** HTTP status, or 0 when transport fails before receiving a response. */
  readonly status: number;

  constructor(status: number) {
    super("Wake request failed.");
    this.name = "JobWakeError";
    this.status =
      Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0;
  }
}
