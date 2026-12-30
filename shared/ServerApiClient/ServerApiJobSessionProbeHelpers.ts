import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import type { Session } from "@supabase/supabase-js";

/** Non-secret classification of a live `auth.getSession()` probe for jobs. */
export type LiveSessionProbe =
  | { kind: "session"; session: Session }
  | { kind: "empty" }
  | { kind: "crossOwner" }
  | { kind: "definitiveError" }
  | { kind: "transient" };

function _isDefinitiveRefreshRejection(options: {
  error: unknown;
  hasSession: boolean;
}): boolean {
  const { error, hasSession } = options;
  if (error === null || error === undefined) {
    return !hasSession;
  }
  if (isAuthRetryableFetchError(error)) {
    return false;
  }
  if (isAuthSessionMissingError(error)) {
    return true;
  }
  const status =
    typeof error === "object" &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : undefined;
  if (status !== undefined) {
    return status === 400 || status === 401 || status === 403;
  }
  return isAuthApiError(error);
}

function _extractSessionUserId(session: unknown): string | undefined {
  if (typeof session !== "object" || session === null || !("user" in session)) {
    return undefined;
  }
  const user = session.user;
  if (typeof user !== "object" || user === null || !("id" in user)) {
    return undefined;
  }
  const userId = user.id;
  return typeof userId === "string" && userId.trim().length > 0
    ? userId
    : undefined;
}

function _isSessionUsableForUser(
  options: Readonly<{
    session: unknown;
    expectedUserId: string;
  }>,
): Session | undefined {
  const { session, expectedUserId } = options;
  if (
    _extractSessionUserId(session) !== expectedUserId ||
    typeof session !== "object" ||
    session === null ||
    !("access_token" in session)
  ) {
    return undefined;
  }
  const token = session.access_token;
  if (typeof token !== "string" || token.trim().length === 0) {
    return undefined;
  }
  return session as Session;
}

function _isSessionUnexpired(session: Session): boolean {
  const expiresAt = session.expires_at;
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) {
    return true;
  }
  return expiresAt * 1000 > Date.now();
}

function _unpackAuthReply(rawReply: unknown): {
  valid: boolean;
  error: unknown;
  session: unknown;
} {
  if (typeof rawReply !== "object" || rawReply === null) {
    return { valid: false, error: undefined, session: undefined };
  }
  const record = rawReply as { data?: unknown; error?: unknown };
  const data =
    typeof record.data === "object" && record.data !== null
      ? (record.data as { session?: unknown })
      : undefined;
  return {
    valid: data !== undefined,
    error: record.error,
    session: data?.session,
  };
}

async function _probeLiveJobSession(
  options: Readonly<{
    expectedUserId: string;
    checkCurrent: () => boolean;
  }>,
): Promise<LiveSessionProbe> {
  try {
    const rawReply: unknown = await AvaSupabase.db().auth.getSession();
    if (!options.checkCurrent()) {
      return { kind: "transient" };
    }
    const unpacked = _unpackAuthReply(rawReply);
    if (!unpacked.valid) {
      return { kind: "transient" };
    }
    const liveUserId = _extractSessionUserId(unpacked.session);
    if (liveUserId !== undefined && liveUserId !== options.expectedUserId) {
      return { kind: "crossOwner" };
    }
    if (unpacked.error !== null && unpacked.error !== undefined) {
      return _isDefinitiveRefreshRejection({
        error: unpacked.error,
        hasSession: Boolean(unpacked.session),
      })
        ? { kind: "definitiveError" }
        : { kind: "transient" };
    }
    if (unpacked.session === null) {
      return { kind: "empty" };
    }
    const verified = _isSessionUsableForUser({
      session: unpacked.session,
      expectedUserId: options.expectedUserId,
    });
    return verified !== undefined
      ? { kind: "session", session: verified }
      : { kind: "transient" };
  } catch {
    return { kind: "transient" };
  }
}

async function _isExpirySupersededByLiveSession(
  options: Readonly<{
    expectedUserId: string;
    rejected?: string;
  }>,
): Promise<boolean> {
  try {
    const auth = AvaSupabase.db().auth;
    if (typeof auth.getSession !== "function") {
      return false;
    }
    const rawReply: unknown = await auth.getSession();
    const unpacked = _unpackAuthReply(rawReply);
    if (!unpacked.valid) {
      return false;
    }
    const liveUserId = _extractSessionUserId(unpacked.session);
    if (liveUserId !== undefined && liveUserId !== options.expectedUserId) {
      return true;
    }
    if (unpacked.error !== null && unpacked.error !== undefined) {
      return false;
    }
    const usable = _isSessionUsableForUser({
      session: unpacked.session,
      expectedUserId: options.expectedUserId,
    });
    if (usable === undefined || !_isSessionUnexpired(usable)) {
      return false;
    }
    return (
      options.rejected === undefined ||
      usable.access_token.trim() !== options.rejected
    );
  } catch {
    return false;
  }
}

function _classifyRefreshReply(
  options: Readonly<{
    rawReply: unknown;
    expectedUserId: string;
  }>,
):
  | { kind: "session"; session: Session }
  | { kind: "definitiveRejection" }
  | { kind: "none" } {
  const { rawReply, expectedUserId } = options;
  const unpacked = _unpackAuthReply(rawReply);
  if (!unpacked.valid) {
    return { kind: "none" };
  }
  const hasError = unpacked.error !== null && unpacked.error !== undefined;
  const hasSessionValue =
    unpacked.session !== null && unpacked.session !== undefined;
  if (!hasError && hasSessionValue) {
    const usable = _isSessionUsableForUser({
      session: unpacked.session,
      expectedUserId,
    });
    return usable !== undefined
      ? { kind: "session", session: usable }
      : { kind: "none" };
  }
  const isDefinitive =
    (hasError || unpacked.session === null) &&
    _isDefinitiveRefreshRejection({
      error: unpacked.error,
      hasSession: Boolean(unpacked.session),
    });
  return isDefinitive ? { kind: "definitiveRejection" } : { kind: "none" };
}

function _matchesToken(
  options: Readonly<{
    session: Session | undefined;
    token?: string;
  }>,
): boolean {
  const { session, token } = options;
  return (
    token !== undefined &&
    session !== undefined &&
    session.access_token.trim() === token
  );
}

async function _executeRefreshSession(
  options: Readonly<{
    expectedUserId: string;
    checkCurrent: () => boolean;
  }>,
): Promise<
  | { kind: "session"; session: Session }
  | { kind: "definitiveRejection" }
  | { kind: "none" }
> {
  try {
    const rawReply: unknown = await AvaSupabase.db().auth.refreshSession();
    if (!options.checkCurrent()) {
      return { kind: "none" };
    }
    return _classifyRefreshReply({
      rawReply,
      expectedUserId: options.expectedUserId,
    });
  } catch {
    return { kind: "none" };
  }
}

/**
 * Live Supabase session probing, auth reply unpacking, and refresh-rejection
 * classification helpers shared by `ServerApiJobRefreshHelpers`,
 * `ServerApiJobRefreshStateHelpers`, and `JobTransportWebAuthHelpers`.
 */
export const ServerApiJobSessionProbeHelpers = {
  /** Classifies whether an auth failure is definitive vs transient/network. */
  isDefinitiveRefreshRejection: _isDefinitiveRefreshRejection,
  /** Validates a session payload for `expectedUserId` with non-blank token. */
  isSessionUsableForUser: _isSessionUsableForUser,
  /** Reports whether a session's `expires_at` is absent or still in future. */
  isSessionUnexpired: _isSessionUnexpired,
  /** Reports whether `session`'s trimmed access token matches `token`. */
  matchesToken: _matchesToken,
  /** Safely extracts `{ valid, error, session }` from an untrusted reply. */
  unpackAuthReply: _unpackAuthReply,
  /** Classifies a `refreshSession()` reply into session, rejection, or none. */
  classifyRefreshReply: _classifyRefreshReply,
  /** Runs `auth.refreshSession()` and classifies the reply for the owner. */
  executeRefreshSession: _executeRefreshSession,
  /** Reads and classifies the live SDK session for an expected owner. */
  probeLiveJobSession: _probeLiveJobSession,
  /**
   * Reports whether live `getSession()` holds another user or a fresh
   * unexpired token for `expectedUserId` distinct from `rejected`.
   */
  isExpirySupersededByLiveSession: _isExpirySupersededByLiveSession,
};
