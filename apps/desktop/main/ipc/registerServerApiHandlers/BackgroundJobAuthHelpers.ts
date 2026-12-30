import type {
  DesktopSession,
  JobReply,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type {
  AuthState,
  JobAuth,
} from "../registerAuthHandlers/registerAuthHandlers";

const NEAR_EXPIRY_WINDOW_MS = 60_000;

/**
 * Auth and transport context shared between `BackgroundJobHandlers` and
 * `BackgroundJobAuthHelpers` for owner-fenced background job execution.
 */
export type BackgroundJobAuthContext = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  authState: AuthState;
  jobAuth: JobAuth;
  fetchImpl: typeof fetch;
  now: () => number;
};

/**
 * Result of checking whether a caller's owner has a usable online token.
 *
 * - `online`: the owner is published online with a usable access token.
 * - `stale`: the published owner or generation no longer matches the caller.
 * - `session`: the owner still matches but has no usable online token.
 */
export type OwnerSessionCheck =
  | { kind: "online"; accessToken: string; nearExpiry: boolean }
  | { kind: "stale" }
  | { kind: "session" };

/** Decision from pre-send or post-401 token acquisition. */
export type JobTokenDecision =
  | { kind: "token"; accessToken: string }
  | { kind: "failure"; reply: JobReply };

function _getMatchingPublishedSession(
  options: Readonly<{
    snapshot: DesktopSession;
    authState: Readonly<AuthState>;
    owner: Readonly<Owner>;
  }>,
): Extract<DesktopSession, { kind: "session" }> | undefined {
  const { snapshot, authState, owner } = options;
  return snapshot.kind === "session" &&
    snapshot.owner.userId === owner.userId &&
    snapshot.owner.generation === owner.generation &&
    authState.user?.id === owner.userId &&
    authState.generation === owner.generation
    ? snapshot
    : undefined;
}

function _isSamePublishedOwner(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
  }>,
): boolean {
  const { authState, jobAuth } = options.context;
  return (
    _getMatchingPublishedSession({
      snapshot: jobAuth.snapshot(),
      authState,
      owner: options.owner,
    }) !== undefined
  );
}

function _getUsableAccessToken(
  options: Readonly<{
    authState: Readonly<AuthState>;
    now: () => number;
  }>,
): { accessToken: string; remainingMs: number } | undefined {
  const token = options.authState.accessToken;
  if (token === null || token.token.trim().length === 0) {
    return undefined;
  }
  const remainingMs = token.expiresAt - options.now();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return undefined;
  }
  return { accessToken: token.token, remainingMs };
}

function _inspectOwnerSession(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
  }>,
): OwnerSessionCheck {
  const { authState, jobAuth, now } = options.context;
  const { owner } = options;
  const snapshot = jobAuth.snapshot();
  if (snapshot.kind !== "session") {
    return authState.generation !== owner.generation
      ? { kind: "stale" }
      : { kind: "session" };
  }
  const published = _getMatchingPublishedSession({
    snapshot,
    authState,
    owner,
  });
  if (published === undefined) {
    return { kind: "stale" };
  }
  if (published.mode !== "online" || authState.mode !== "online") {
    return { kind: "session" };
  }
  const usable = _getUsableAccessToken({ authState, now });
  if (usable === undefined) {
    return { kind: "session" };
  }
  return {
    kind: "online",
    accessToken: usable.accessToken,
    nearExpiry: usable.remainingMs <= NEAR_EXPIRY_WINDOW_MS,
  };
}

function _sessionOrStaleReply(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    status: 0 | 401;
  }>,
): JobReply {
  return _isSamePublishedOwner({
    context: options.context,
    owner: options.owner,
  })
    ? { kind: "failure", reason: "session", status: options.status, data: null }
    : { kind: "failure", reason: "stale", status: 0, data: null };
}

function _finalizeExecuteReply(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    reply: JobReply;
  }>,
): JobReply {
  const { context, owner, reply } = options;
  if (reply.kind === "failure" && reply.reason === "stale") {
    return _isSamePublishedOwner({ context, owner })
      ? { kind: "failure", reason: "session", status: 0, data: null }
      : reply;
  }
  const finalState = _inspectOwnerSession({ context, owner });
  return finalState.kind === "online"
    ? reply
    : _sessionOrStaleReply({ context, owner, status: 0 });
}

async function _getInitialToken(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
  }>,
): Promise<JobTokenDecision> {
  const { context, owner } = options;
  const initial = _inspectOwnerSession({ context, owner });
  if (initial.kind !== "online") {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: initial.kind, status: 0, data: null },
    };
  }
  if (!initial.nearExpiry) {
    return { kind: "token", accessToken: initial.accessToken };
  }
  const refreshed = await context.jobAuth.refresh(owner);
  const after = _inspectOwnerSession({ context, owner });
  if (refreshed && after.kind === "online") {
    return { kind: "token", accessToken: after.accessToken };
  }
  return {
    kind: "failure",
    reply: _sessionOrStaleReply({ context, owner, status: 0 }),
  };
}

async function _getRetryTokenAfter401(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    rejectedToken: string;
  }>,
): Promise<JobTokenDecision> {
  const { context, owner, rejectedToken } = options;
  const { authState, jobAuth, now } = context;
  const published = _getMatchingPublishedSession({
    snapshot: jobAuth.snapshot(),
    authState,
    owner,
  });
  if (published === undefined) {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: "stale", status: 0, data: null },
    };
  }
  if (published.mode !== "online" || authState.mode !== "online") {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: "session", status: 401, data: null },
    };
  }
  const usable = _getUsableAccessToken({ authState, now });
  if (usable !== undefined && usable.accessToken !== rejectedToken) {
    return { kind: "token", accessToken: usable.accessToken };
  }
  const refreshed = await jobAuth.refresh(owner);
  const after = _inspectOwnerSession({ context, owner });
  if (refreshed && after.kind === "online") {
    return { kind: "token", accessToken: after.accessToken };
  }
  return {
    kind: "failure",
    reply: _sessionOrStaleReply({ context, owner, status: 401 }),
  };
}

/**
 * Owner-fencing, token-usability, and 401 rotation/refresh helpers used
 * exclusively by `BackgroundJobHandlers`.
 */
export const BackgroundJobAuthHelpers = {
  /**
   * Verifies owner, generation, online mode, current user, and usable token.
   */
  inspectOwnerSession: _inspectOwnerSession,

  /** Maps post-check auth loss to `session` (same owner) or `stale`. */
  sessionOrStaleReply: _sessionOrStaleReply,

  /** Re-verifies session invariants right before returning a reply to IPC. */
  finalizeExecuteReply: _finalizeExecuteReply,

  /**
   * Acquires the initial usable token, joining guarded refresh if near expiry.
   */
  getInitialToken: _getInitialToken,

  /**
   * Reuses a concurrently rotated token or forces one guarded refresh on 401.
   */
  getRetryTokenAfter401: _getRetryTokenAfter401,
};
