import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { ServerApiJobSessionProbeHelpers } from "$/ServerApiClient/ServerApiJobSessionProbeHelpers.ts";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { Session } from "@supabase/supabase-js";

/**
 * Optional settings for {@link ServerApiSessionRefresher.refreshForJobs} to
 * reuse an already-rotated bearer or supply a custom current-ticket predicate.
 */
export type JobRefreshOptions = {
  rejectedAccessToken?: string;
  isCurrent?: (ticket: Readonly<JobTicket>) => boolean;
};

type PreFlightReuseOutcome =
  | { kind: "done"; session: Session | undefined }
  | { kind: "refresh"; preProbed: boolean };

type JobRefreshFlightContext = {
  ticket: Readonly<JobTicket>;
  flightKey: string;
  rejected?: string;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
};

const inFlightJobRefreshes = new Map<string, Promise<Session | undefined>>();
const completedFlightsByScope = new WeakMap<JobScope, number>();
const expiredScopeKeys = new Set<string>();

async function _notifyExpiredIfCurrent(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipLiveCheck: boolean;
}): Promise<void> {
  const { context, skipLiveCheck } = options;
  const { ticket, rejected, checkCurrent, notifyExpired } = context;
  if (!checkCurrent()) {
    return;
  }
  const superseded =
    !skipLiveCheck &&
    (await ServerApiJobSessionProbeHelpers.isExpirySupersededByLiveSession({
      expectedUserId: ticket.scope.userId,
      rejected,
    }));
  if (superseded || !checkCurrent()) {
    return;
  }
  const scopeKey = `web:${ticket.scope.userId}:${ticket.scope.generation}`;
  if (expiredScopeKeys.has(scopeKey)) {
    return;
  }
  expiredScopeKeys.add(scopeKey);
  notifyExpired();
}

async function _finalizeJobRefreshReply(options: {
  rawReply: unknown;
  context: Readonly<JobRefreshFlightContext>;
}): Promise<Session | undefined> {
  const { rawReply, context } = options;
  if (!context.checkCurrent()) {
    return undefined;
  }
  const unpacked = ServerApiJobSessionProbeHelpers.unpackAuthReply(rawReply);
  if (!unpacked.valid) {
    return undefined;
  }
  const hasError = unpacked.error !== null && unpacked.error !== undefined;
  const hasSessionValue =
    unpacked.session !== null && unpacked.session !== undefined;
  if (!hasError && hasSessionValue) {
    return ServerApiJobSessionProbeHelpers.isSessionUsableForUser({
      session: unpacked.session,
      expectedUserId: context.ticket.scope.userId,
    });
  }
  const isDefinitive =
    (hasError || unpacked.session === null) &&
    ServerApiJobSessionProbeHelpers.isDefinitiveRefreshRejection({
      error: unpacked.error,
      hasSession: Boolean(unpacked.session),
    });
  if (isDefinitive) {
    await _notifyExpiredIfCurrent({ context, skipLiveCheck: false });
  }
  return undefined;
}

async function _probeBeforeActualRefresh(
  context: Readonly<JobRefreshFlightContext>,
): Promise<{ proceed: boolean; observedToken?: string }> {
  const probe = await ServerApiJobSessionProbeHelpers.probeLiveJobSession({
    expectedUserId: context.ticket.scope.userId,
    checkCurrent: context.checkCurrent,
  });
  if (
    !context.checkCurrent() ||
    probe.kind === "crossOwner" ||
    probe.kind === "transient"
  ) {
    return { proceed: false };
  }
  if (probe.kind === "definitiveError") {
    await _notifyExpiredIfCurrent({ context, skipLiveCheck: true });
    return { proceed: false };
  }
  return {
    proceed: true,
    observedToken:
      probe.kind === "session" ? probe.session.access_token.trim() : undefined,
  };
}

async function _executeActualRefresh(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipPreProbe: boolean;
}): Promise<Session | undefined> {
  const { context, skipPreProbe } = options;
  if (!context.checkCurrent()) {
    return undefined;
  }
  let effectiveContext = context;
  if (!skipPreProbe) {
    const preProbe = await _probeBeforeActualRefresh(context);
    if (!preProbe.proceed) {
      return undefined;
    }
    if (
      context.rejected === undefined &&
      preProbe.observedToken !== undefined
    ) {
      effectiveContext = { ...context, rejected: preProbe.observedToken };
    }
  }
  try {
    const rawReply: unknown = await AvaSupabase.db().auth.refreshSession();
    return await _finalizeJobRefreshReply({
      rawReply,
      context: effectiveContext,
    });
  } catch {
    return undefined;
  }
}

function _joinOrStartActualRefresh(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipPreProbe: boolean;
}): Promise<{ session: Session | undefined; joinedExisting: boolean }> {
  const { context } = options;
  const { ticket, flightKey, checkCurrent } = context;
  const existing = inFlightJobRefreshes.get(flightKey);
  if (existing !== undefined) {
    return existing.then((session) => {
      return {
        session: checkCurrent() ? session : undefined,
        joinedExisting: true,
      };
    });
  }
  const flight = _executeActualRefresh(options).finally(() => {
    completedFlightsByScope.set(
      ticket.scope,
      (completedFlightsByScope.get(ticket.scope) ?? 0) + 1,
    );
    if (inFlightJobRefreshes.get(flightKey) === flight) {
      inFlightJobRefreshes.delete(flightKey);
    }
  });
  inFlightJobRefreshes.set(flightKey, flight);
  return flight.then((session) => {
    return { session, joinedExisting: false };
  });
}

async function _tryReuseRotatedBearer(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<PreFlightReuseOutcome> {
  const probe = await ServerApiJobSessionProbeHelpers.probeLiveJobSession({
    expectedUserId: context.ticket.scope.userId,
    checkCurrent: context.checkCurrent,
  });
  if (
    !context.checkCurrent() ||
    probe.kind === "crossOwner" ||
    probe.kind === "transient"
  ) {
    return { kind: "done", session: undefined };
  }
  if (probe.kind === "definitiveError") {
    await _notifyExpiredIfCurrent({ context, skipLiveCheck: true });
    return { kind: "done", session: undefined };
  }
  if (
    probe.kind === "session" &&
    probe.session.access_token.trim() !== context.rejected &&
    ServerApiJobSessionProbeHelpers.isSessionUnexpired(probe.session)
  ) {
    return { kind: "done", session: probe.session };
  }
  return { kind: "refresh", preProbed: true };
}

async function _runFlightAvoidingRejected(options: {
  context: Readonly<JobRefreshFlightContext>;
  preProbed: boolean;
}): Promise<Session | undefined> {
  const { context, preProbed } = options;
  const { rejected, checkCurrent } = context;
  let outcome = await _joinOrStartActualRefresh({
    context,
    skipPreProbe: preProbed,
  });
  if (!checkCurrent()) {
    return undefined;
  }
  if (
    outcome.joinedExisting &&
    rejected !== undefined &&
    outcome.session !== undefined &&
    outcome.session.access_token.trim() === rejected
  ) {
    outcome = await _joinOrStartActualRefresh({
      context,
      skipPreProbe: false,
    });
    if (!checkCurrent()) {
      return undefined;
    }
  }
  if (
    rejected !== undefined &&
    outcome.session !== undefined &&
    outcome.session.access_token.trim() === rejected
  ) {
    return undefined;
  }
  return outcome.session;
}

async function _refreshAfterReuseProbe(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<Session | undefined> {
  const { ticket, flightKey } = context;
  const completedBefore = completedFlightsByScope.get(ticket.scope) ?? 0;
  let pre = await _tryReuseRotatedBearer(context);
  if (
    pre.kind === "refresh" &&
    inFlightJobRefreshes.get(flightKey) === undefined &&
    (completedFlightsByScope.get(ticket.scope) ?? 0) !== completedBefore
  ) {
    pre = await _tryReuseRotatedBearer(context);
  }
  if (pre.kind === "done") {
    return pre.session;
  }
  return await _runFlightAvoidingRejected({
    context,
    preProbed: pre.preProbed,
  });
}

function _refreshForJobs(options: {
  ticket: Readonly<JobTicket>;
  refreshOptions?: Readonly<JobRefreshOptions>;
  notifyExpired: () => void;
}): Promise<Session | undefined> {
  const { ticket, refreshOptions, notifyExpired } = options;
  if (ticket.scope.platform !== "web") {
    return Promise.resolve(undefined);
  }
  const checkCurrent = () => {
    return refreshOptions?.isCurrent !== undefined
      ? refreshOptions.isCurrent(ticket)
      : JobSession.isCurrent(ticket.scope, ticket.revision);
  };
  if (!checkCurrent()) {
    return Promise.resolve(undefined);
  }
  const flightKey =
    `web:${ticket.scope.userId}:${ticket.scope.generation}:${ticket.revision}`;
  const trimmed = refreshOptions?.rejectedAccessToken?.trim();
  const rejected =
    trimmed !== undefined && trimmed.length > 0 ? trimmed : undefined;
  const context: JobRefreshFlightContext = {
    ticket,
    flightKey,
    rejected,
    checkCurrent,
    notifyExpired,
  };
  if (
    rejected !== undefined &&
    inFlightJobRefreshes.get(flightKey) === undefined
  ) {
    return _refreshAfterReuseProbe({ ...context, rejected });
  }
  return _runFlightAvoidingRejected({ context, preProbed: false });
}

/**
 * Same-scope single-flight web session refresh helpers used exclusively by
 * `ServerApiSessionRefresher.refreshForJobs`.
 */
export const ServerApiJobRefreshHelpers = {
  /** Resets tracked per-scope expiry notifications when the handler changes. */
  resetExpiredScopes: (): void => {
    expiredScopeKeys.clear();
  },
  /** Executes the scoped single-flight web refresh for background jobs. */
  refreshForJobs: _refreshForJobs,
};
