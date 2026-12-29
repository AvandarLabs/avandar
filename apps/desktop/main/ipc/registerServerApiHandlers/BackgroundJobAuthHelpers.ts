import type {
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

/** Result of checking whether a caller's owner has a usable online token. */
export type OwnerSessionCheck =
  | { kind: "online"; accessToken: string; nearExpiry: boolean }
  | { kind: "stale" }
  | { kind: "session" };

/** Decision from pre-send or post-401 token acquisition. */
export type JobTokenDecision =
  | { kind: "token"; accessToken: string }
  | { kind: "failure"; reply: JobReply };

function _isBlockedGenericRpc(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized.startsWith("rpc_background_jobs__") ||
    normalized.startsWith("public.rpc_background_jobs__") ||
    normalized.startsWith("background_jobs__") ||
    normalized.startsWith("public.background_jobs__")
  );
}

const EDGE_BASE_ORIGIN = "https://edge.invalid";
const EDGE_BASE_URL = `${EDGE_BASE_ORIGIN}/functions/v1/`;

function _decodePathSegments(rawPath: string): string | undefined {
  const decoded: string[] = [];
  const valid = rawPath.split("/").every((segment) => {
    try {
      decoded.push(decodeURIComponent(segment));
      return true;
    } catch {
      return false;
    }
  });
  return valid ? decoded.join("/") : undefined;
}

function _isBlockedGenericEdgeRoute(
  options: Readonly<{ route: string; interpolated: string }>,
): boolean {
  return [options.route, options.interpolated].some((candidate) => {
    const rawPath = candidate.split(/[?#]/)[0] ?? "";
    const decoded = _decodePathSegments(rawPath);
    if (decoded === undefined) {
      return true;
    }
    try {
      const resolved = new URL(decoded.replace(/^\/+/, ""), EDGE_BASE_URL);
      if (resolved.origin !== EDGE_BASE_ORIGIN) {
        return true;
      }
      const normalized = resolved.pathname
        .replace(/\/+/g, "/")
        .replace(/\/+$/, "")
        .toLowerCase();
      return (
        !normalized.startsWith("/functions/v1/") ||
        normalized === "/functions/v1/jobs" ||
        normalized.startsWith("/functions/v1/jobs/")
      );
    } catch {
      return true;
    }
  });
}

function _isSamePublishedOwner(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
  }>,
): boolean {
  const { authState, jobAuth } = options.context;
  const { owner } = options;
  const snap = jobAuth.snapshot();
  return (
    snap.kind === "session" &&
    snap.owner.userId === owner.userId &&
    snap.owner.generation === owner.generation &&
    authState.user?.id === owner.userId &&
    authState.generation === owner.generation
  );
}

function _inspectOwnerSession(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
  }>,
): OwnerSessionCheck {
  const { authState, jobAuth, now } = options.context;
  const { owner } = options;
  const snap = jobAuth.snapshot();
  if (snap.kind === "signedOut" || snap.kind === "transition") {
    return authState.generation !== owner.generation
      ? { kind: "stale" }
      : { kind: "session" };
  }
  if (
    snap.owner.userId !== owner.userId ||
    snap.owner.generation !== owner.generation ||
    authState.user?.id !== owner.userId ||
    authState.generation !== owner.generation
  ) {
    return { kind: "stale" };
  }
  if (snap.mode !== "online" || authState.mode !== "online") {
    return { kind: "session" };
  }
  const token = authState.accessToken;
  if (token === null || token.token.trim().length === 0) {
    return { kind: "session" };
  }
  const remainingMs = token.expiresAt - now();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return { kind: "session" };
  }
  return {
    kind: "online",
    accessToken: token.token,
    nearExpiry: remainingMs <= NEAR_EXPIRY_WINDOW_MS,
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
  if (!_isSamePublishedOwner({ context, owner })) {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: "stale", status: 0, data: null },
    };
  }
  const snap = jobAuth.snapshot();
  if (
    snap.kind !== "session" ||
    snap.mode !== "online" ||
    authState.mode !== "online"
  ) {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: "session", status: 401, data: null },
    };
  }
  const current = authState.accessToken;
  if (
    current !== null &&
    current.token.trim().length > 0 &&
    current.token !== rejectedToken &&
    current.expiresAt > now()
  ) {
    return { kind: "token", accessToken: current.token };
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
 * Owner-fencing, token-usability, 401 rotation/refresh, and generic-IPC bypass
 * guards used exclusively by `BackgroundJobHandlers`.
 */
export const BackgroundJobAuthHelpers = {
  /**
   * Returns whether `name` targets a background job RPC blocked on generic IPC.
   */
  isBlockedGenericRpc: _isBlockedGenericRpc,

  /** Returns whether a generic edge route targets `/functions/v1/jobs/*`. */
  isBlockedGenericEdgeRoute: _isBlockedGenericEdgeRoute,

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
