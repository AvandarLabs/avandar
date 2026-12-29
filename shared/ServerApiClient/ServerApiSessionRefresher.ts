import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { Session } from "@supabase/supabase-js";

/**
 * Thrown when a server call comes back `401 Unauthorized` and a session
 * refresh could not produce a usable session (the refresh token is gone,
 * expired, or itself rejected). Callers should treat this as "the session is
 * dead" rather than a transient error: the handler registered via
 * {@link ServerApiSessionRefresher.setOnExpired} has already been invoked to
 * drive the sign-out / redirect UX.
 */
export class SessionExpiredError extends Error {
  constructor(route: string) {
    super(`Session expired while calling '${route}'. Please sign in again.`);
    this.name = "SessionExpiredError";
  }
}

/**
 * Optional settings for {@link ServerApiSessionRefresher.refreshForJobs} to
 * reuse an already-rotated bearer or supply a custom current-ticket predicate.
 */
export type JobRefreshOptions = {
  rejectedAccessToken?: string;
  isCurrent?: (ticket: Readonly<JobTicket>) => boolean;
};

/**
 * App-registered reaction to an unrecoverable session expiry (show a toast,
 * clear the local session, redirect to sign-in). Lives here so the
 * platform-shared layer can signal the web/desktop app layer without importing
 * its UI or router. Invoked at most once per failed refresh (see
 * {@link ServerApiSessionRefresher.refreshOnce}), so concurrent 401s do not
 * stack duplicate toasts.
 */
let onSessionExpired: (() => void) | undefined = undefined;

/**
 * The in-flight refresh, shared by every caller that hits a 401 while a
 * refresh is already running. This is the single-flight guard: N concurrent
 * 401s trigger exactly one call to Supabase's token endpoint, and all N await
 * the same result. Reset to `undefined` once settled so a genuinely later
 * expiry can refresh again.
 *
 * Deliberately module-level, not per-client: `createServerApiClient()` is not
 * memoized and every domain client instantiates its own adapter, so instance
 * state would give each one its own lock and fire one refresh per client on a
 * concurrent-401 storm. A single module-global owner keeps the single flight
 * shared across every adapter (browser + IPC) and every domain client.
 */
let inFlightRefresh: Promise<Session | undefined> | undefined = undefined;

const inFlightJobRefreshes = new Map<string, Promise<Session | undefined>>();
let expiredRevisionsByScope = new WeakMap<JobScope, Set<number>>();

async function _doRefresh(): Promise<Session | undefined> {
  const { data, error } = await AvaSupabase.db().auth.refreshSession();
  if (error || !data.session) {
    // Unrecoverable: signal the app layer exactly once for this attempt.
    onSessionExpired?.();
    return undefined;
  }
  return data.session;
}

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

function _isSessionUsableForUser(options: {
  session: Session | null;
  expectedUserId: string;
}): Session | undefined {
  const { session, expectedUserId } = options;
  if (!session || session.user?.id !== expectedUserId) {
    return undefined;
  }
  const token = session.access_token.trim();
  return token.length > 0 ? session : undefined;
}

function _isSessionUnexpired(session: Session): boolean {
  const expiresAt = session.expires_at;
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) {
    return true;
  }
  return expiresAt * 1000 > Date.now();
}

type JobRefreshRunOptions = {
  ticket: Readonly<JobTicket>;
  rejectedAccessToken?: string;
  checkCurrent: () => boolean;
};

async function _readLiveJobSession(
  options: Readonly<{
    expectedUserId: string;
    checkCurrent: () => boolean;
  }>,
): Promise<Session | undefined> {
  try {
    const { data, error } = await AvaSupabase.db().auth.getSession();
    if (!options.checkCurrent() || error) {
      return undefined;
    }
    return _isSessionUsableForUser({
      session: data.session,
      expectedUserId: options.expectedUserId,
    });
  } catch {
    return undefined;
  }
}

function _notifyExpiredOnceForTicket(ticket: Readonly<JobTicket>): void {
  const seen = expiredRevisionsByScope.get(ticket.scope) ?? new Set<number>();
  if (seen.has(ticket.revision)) {
    return;
  }
  seen.add(ticket.revision);
  expiredRevisionsByScope.set(ticket.scope, seen);
  onSessionExpired?.();
}

function _finalizeJobRefreshReply(
  options: Readonly<{
    refreshed: Awaited<
      ReturnType<ReturnType<typeof AvaSupabase.db>["auth"]["refreshSession"]>
    >;
    ticket: Readonly<JobTicket>;
    checkCurrent: () => boolean;
  }>,
): Session | undefined {
  const { refreshed, ticket, checkCurrent } = options;
  if (!checkCurrent()) {
    return undefined;
  }
  const verified = refreshed.error
    ? undefined
    : _isSessionUsableForUser({
        session: refreshed.data.session,
        expectedUserId: ticket.scope.userId,
      });
  if (verified !== undefined) {
    return verified;
  }
  if (
    (refreshed.error !== null || !refreshed.data.session) &&
    _isDefinitiveRefreshRejection({
      error: refreshed.error,
      hasSession: Boolean(refreshed.data.session),
    }) &&
    checkCurrent()
  ) {
    _notifyExpiredOnceForTicket(ticket);
  }
  return undefined;
}

async function _runJobRefreshFlight(
  options: Readonly<JobRefreshRunOptions>,
): Promise<Session | undefined> {
  const { ticket, rejectedAccessToken, checkCurrent } = options;
  if (!checkCurrent()) {
    return undefined;
  }
  const liveSession = await _readLiveJobSession({
    expectedUserId: ticket.scope.userId,
    checkCurrent,
  });
  if (liveSession === undefined) {
    return undefined;
  }
  const liveToken = liveSession.access_token.trim();
  if (
    rejectedAccessToken !== undefined &&
    liveToken !== rejectedAccessToken &&
    _isSessionUnexpired(liveSession)
  ) {
    return liveSession;
  }
  try {
    const refreshed = await AvaSupabase.db().auth.refreshSession();
    return _finalizeJobRefreshReply({
      refreshed,
      ticket,
      checkCurrent,
    });
  } catch {
    return undefined;
  }
}

function _refreshForJobs(
  ticket: Readonly<JobTicket>,
  options?: Readonly<JobRefreshOptions>,
): Promise<Session | undefined> {
  if (ticket.scope.platform !== "web") {
    return Promise.resolve(undefined);
  }
  const checkCurrent = () => {
    return options?.isCurrent !== undefined
      ? options.isCurrent(ticket)
      : JobSession.isCurrent(ticket.scope, ticket.revision);
  };
  if (!checkCurrent()) {
    return Promise.resolve(undefined);
  }
  const flightKey =
    `web:${ticket.scope.userId}:${ticket.scope.generation}:${ticket.revision}`;
  const existing = inFlightJobRefreshes.get(flightKey);
  if (existing !== undefined) {
    return existing.then((session) => {
      return checkCurrent() ? session : undefined;
    });
  }
  const flight = _runJobRefreshFlight({
    ticket,
    rejectedAccessToken: options?.rejectedAccessToken,
    checkCurrent,
  }).finally(() => {
    if (inFlightJobRefreshes.get(flightKey) === flight) {
      inFlightJobRefreshes.delete(flightKey);
    }
  });
  inFlightJobRefreshes.set(flightKey, flight);
  return flight;
}

/**
 * Module-level client that owns the single-flight Supabase session refresh the
 * `ServerApi` adapters run when an edge-function call returns `401`. Exposed as
 * a singleton object (call `ServerApiSessionRefresher.refreshOnce()`) so the
 * process-global refresh lock and expiry handler stay shared across every
 * adapter and domain client instead of being duplicated per client instance.
 */
export const ServerApiSessionRefresher = {
  /**
   * Register the handler run when a session refresh fails unrecoverably. The
   * app layer wires this up once at startup. Pass `undefined` to clear it
   * (used by tests).
   *
   * @param handler - The reaction to run, or `undefined` to unregister.
   */
  setOnExpired: (handler: (() => void) | undefined): void => {
    onSessionExpired = handler;
    expiredRevisionsByScope = new WeakMap();
  },

  /**
   * Refresh the Supabase session at most once across all concurrent callers.
   *
   * The access token our clients hold may be time-valid yet signed by a retired
   * JWT signing key, so Supabase's own auto-refresh timer will not fire early;
   * an explicit refresh on a 401 is what migrates the client onto a token
   * signed by the current key. The refresh token is opaque and unaffected by
   * signing-key rotation, so this succeeds as long as the session itself is
   * still alive.
   *
   * @returns The fresh session, or `undefined` if the session could not be
   * refreshed (in which case the {@link ServerApiSessionRefresher.setOnExpired}
   * handler has been invoked).
   */
  refreshOnce: (): Promise<Session | undefined> => {
    if (inFlightRefresh === undefined) {
      inFlightRefresh = _doRefresh().finally(() => {
        inFlightRefresh = undefined;
      });
    }
    return inFlightRefresh;
  },

  /**
   * Refreshes the web Supabase session under a same-scope single flight for
   * background job requests and `JobSession` recovery. Reuses an already
   * rotated bearer for the same scope, discards stale or cross-owner replies,
   * and invokes the expiry handler once only on definitive current-session
   * rejection.
   */
  refreshForJobs: _refreshForJobs,
};
