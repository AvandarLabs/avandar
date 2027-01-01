/** Machine-readable reason a location read scope is invalid or revoked. */
export type LocationReadScopeErrorCode =
  | "missing-identity"
  | "not-authenticated"
  | "owner-mismatch"
  | "session-generation-mismatch"
  | "workspace-epoch-mismatch"
  | "dataset-epoch-mismatch"
  | "platform-mismatch";

const ERROR_MESSAGES: Record<LocationReadScopeErrorCode, string> = {
  "missing-identity":
    "Cannot authorize location read because scope identity is missing.",
  "not-authenticated":
    "Cannot use location read scope because no user is authenticated.",
  "owner-mismatch":
    "Cannot use location read scope because the authenticated user changed.",
  "session-generation-mismatch":
    "Cannot use location read scope because the session generation changed.",
  "workspace-epoch-mismatch":
    "Cannot use location read scope because the workspace scope was revoked.",
  "dataset-epoch-mismatch":
    "Cannot use location read scope because the dataset scope was revoked.",
  "platform-mismatch":
    "Cannot use location read scope because the runtime platform changed.",
};

/**
 * Thrown when a location read scope ticket or in-flight authorization is no
 * longer valid for the active authenticated session, dataset epoch, or
 * platform.
 *
 * Callers and query retry predicates branch on `instanceof` and `code` so
 * revoked scopes propagate immediately without retrying or exposing raw
 * identity details.
 */
export class LocationReadScopeError extends Error {
  /** Which scope invariant failed. */
  readonly code: LocationReadScopeErrorCode;

  /** Creates a non-PII scope revocation error for the given condition. */
  constructor(code: LocationReadScopeErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = "LocationReadScopeError";
    this.code = code;
  }
}
