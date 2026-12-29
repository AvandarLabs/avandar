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

function _decodeSafeEdgeSegment(segment: string): string | undefined {
  try {
    const decoded = decodeURIComponent(segment);
    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("?") ||
      decoded.includes("#")
    ) {
      return undefined;
    }
    return decoded.toLowerCase();
  } catch {
    return undefined;
  }
}

function _isBlockedEdgeUrl(resolved: Readonly<URL>): boolean {
  if (
    resolved.origin !== EDGE_BASE_ORIGIN ||
    resolved.search !== "" ||
    resolved.hash !== ""
  ) {
    return true;
  }
  const rawSegments = resolved.pathname.split("/").filter((segment) => {
    return segment.length > 0;
  });
  if (
    rawSegments.length < 3 ||
    rawSegments[0]?.toLowerCase() !== "functions" ||
    rawSegments[1]?.toLowerCase() !== "v1"
  ) {
    return true;
  }
  const decodedTail: string[] = [];
  const tailSafe = rawSegments.slice(2).every((segment) => {
    const decoded = _decodeSafeEdgeSegment(segment);
    if (decoded === undefined) {
      return false;
    }
    decodedTail.push(decoded);
    return true;
  });
  return !tailSafe || decodedTail[0] === "jobs";
}

function _isBlockedGenericEdgeRoute(
  options: Readonly<{ route: string; interpolated: string }>,
): boolean {
  return [options.route, options.interpolated].some((candidate) => {
    try {
      const direct = new URL(`${EDGE_BASE_URL}${candidate}`);
      const relative = new URL(candidate.replace(/^\/+/, ""), EDGE_BASE_URL);
      return _isBlockedEdgeUrl(direct) || _isBlockedEdgeUrl(relative);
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
  const snap = jobAuth.snapshot();
  const matchesOwner =
    snap.kind === "session" &&
    snap.owner.userId === owner.userId &&
    snap.owner.generation === owner.generation &&
    authState.user?.id === owner.userId &&
    authState.generation === owner.generation;
  if (!matchesOwner) {
    return {
      kind: "failure",
      reply: { kind: "failure", reason: "stale", status: 0, data: null },
    };
  }
  if (snap.mode !== "online" || authState.mode !== "online") {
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
