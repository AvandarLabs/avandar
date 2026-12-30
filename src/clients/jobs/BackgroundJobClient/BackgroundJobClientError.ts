/**
 * Fixed domain failure kinds for `BackgroundJobClient` and `forJobSession`:
 * `unavailable` (session or network not ready), `stale` (ownership mismatch),
 * `forbidden` (authenticated by-ID 403), `cancel_not_allowed` (uniform cancel
 * RPC hint), and `transient` (transport, HTTP, validation, or parse errors).
 */
export type BackgroundJobErrorKind =
  | "unavailable"
  | "stale"
  | "forbidden"
  | "cancel_not_allowed"
  | "transient";

const ERROR_MESSAGES: Record<BackgroundJobErrorKind, string> = {
  unavailable: "Background job access is currently unavailable.",
  stale: "Background job session is no longer current.",
  forbidden: "Background job access was denied.",
  cancel_not_allowed: "Background job cannot be cancelled.",
  transient: "Background job request failed.",
};

/**
 * Sanitized domain error thrown by `BackgroundJobClient` and `forJobSession`
 * with a fixed `kind` and message omitting payloads, hints, URLs, and auth.
 */
export class BackgroundJobClientError extends Error {
  /** Fixed domain failure classification for client callers and hooks. */
  readonly kind: BackgroundJobErrorKind;
  constructor(kind: BackgroundJobErrorKind) {
    super(ERROR_MESSAGES[kind]);
    this.name = "BackgroundJobClientError";
    this.kind = kind;
  }
}
