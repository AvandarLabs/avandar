import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

function _staleFailure(): JobReply {
  return { kind: "failure", reason: "stale", status: 0, data: null };
}

function _sessionFailure(status: 0 | 401): JobReply {
  return { kind: "failure", reason: "session", status, data: null };
}

function _sessionRefreshedFailure(): JobReply {
  return {
    kind: "failure",
    reason: "session_refreshed",
    status: 401,
    data: null,
  };
}

function _networkFailure(): JobReply {
  return { kind: "failure", reason: "network", status: 0, data: null };
}

function _invalidFailure(status = 0): JobReply {
  return { kind: "failure", reason: "invalid", status, data: null };
}

/**
 * Builders for sanitized background job failure replies. Use them wherever a
 * job transport fails closed, for example when a session scope goes stale or
 * a reply fails validation.
 */
export const BackgroundJobFailureReplies = {
  /** Builds a sanitized `stale` failure reply. */
  stale: _staleFailure,
  /** Builds a sanitized `session` failure reply with status `0` or `401`. */
  session: _sessionFailure,
  /** Builds a sanitized `session_refreshed` failure reply. */
  sessionRefreshed: _sessionRefreshedFailure,
  /** Builds a sanitized `network` failure reply. */
  network: _networkFailure,
  /** Builds a sanitized `invalid` failure reply with an optional status. */
  invalid: _invalidFailure,
};
