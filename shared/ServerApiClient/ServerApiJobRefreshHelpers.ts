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

type ActualRefreshFlightOptions = {
  ticket: Readonly<JobTicket>;
  flightKey: string;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
  skipPreProbe: boolean;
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
let expiredRevisionsByScope = new WeakMap<JobScope, Set<number>>();

async function _notifyExpiredIfCurrent(options: {
  ticket: Readonly<JobTicket>;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
  skipLiveCheck: boolean;
}): Promise<void> {
  const { ticket, checkCurrent, notifyExpired, skipLiveCheck } = options;
  if (!checkCurrent()) {
    return;
  }
  const switched =
    !skipLiveCheck &&
    (await ServerApiJobSessionProbeHelpers.isDifferentUserLive(
      ticket.scope.userId,
    ));
  if (switched || !checkCurrent()) {
    return;
  }
  const seen = expiredRevisionsByScope.get(ticket.scope) ?? new Set<number>();
  if (seen.has(ticket.revision)) {
    return;
  }
  seen.add(ticket.revision);
  expiredRevisionsByScope.set(ticket.scope, seen);
  notifyExpired();
}

async function _finalizeJobRefreshReply(options: {
  rawReply: unknown;
  ticket: Readonly<JobTicket>;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
}): Promise<Session | undefined> {
  const { rawReply, ticket, checkCurrent, notifyExpired } = options;
  if (!checkCurrent()) {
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
      expectedUserId: ticket.scope.userId,
    });
  }
  const isDefinitive =
    (hasError || unpacked.session === null) &&
    ServerApiJobSessionProbeHelpers.isDefinitiveRefreshRejection({
      error: unpacked.error,
      hasSession: Boolean(unpacked.session),
    });
  if (isDefinitive) {
    await _notifyExpiredIfCurrent({
      ticket,
      checkCurrent,
      notifyExpired,
      skipLiveCheck: false,
    });
  }
  return undefined;
}

async function _probeBeforeActualRefresh(options: {
  ticket: Readonly<JobTicket>;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
}): Promise<boolean> {
  const { ticket, checkCurrent, notifyExpired } = options;
  const probe = await ServerApiJobSessionProbeHelpers.probeLiveJobSession({
    expectedUserId: ticket.scope.userId,
    checkCurrent,
  });
  if (
    !checkCurrent() ||
    probe.kind === "crossOwner" ||
    probe.kind === "transient"
  ) {
    return false;
  }
  if (probe.kind === "definitiveError") {
    await _notifyExpiredIfCurrent({
      ticket,
      checkCurrent,
      notifyExpired,
      skipLiveCheck: true,
    });
    return false;
  }
  return true;
}

async function _executeActualRefresh(
  options: Readonly<ActualRefreshFlightOptions>,
): Promise<Session | undefined> {
  const { ticket, checkCurrent, notifyExpired, skipPreProbe } = options;
  if (!checkCurrent()) {
    return undefined;
  }
  if (!skipPreProbe) {
    const proceed = await _probeBeforeActualRefresh({
      ticket,
      checkCurrent,
      notifyExpired,
    });
    if (!proceed) {
      return undefined;
    }
  }
  try {
    const rawReply: unknown = await AvaSupabase.db().auth.refreshSession();
    return await _finalizeJobRefreshReply({
      rawReply,
      ticket,
      checkCurrent,
      notifyExpired,
    });
  } catch {
    return undefined;
  }
}

function _joinOrStartActualRefresh(
  options: Readonly<ActualRefreshFlightOptions>,
): Promise<Session | undefined> {
  const { flightKey, checkCurrent } = options;
  const existing = inFlightJobRefreshes.get(flightKey);
  if (existing !== undefined) {
    return existing.then((session) => {
      return checkCurrent() ? session : undefined;
    });
  }
  const flight = _executeActualRefresh(options).finally(() => {
    if (inFlightJobRefreshes.get(flightKey) === flight) {
      inFlightJobRefreshes.delete(flightKey);
    }
  });
  inFlightJobRefreshes.set(flightKey, flight);
  return flight;
}

async function _tryReuseRotatedBearer(options: {
  ticket: Readonly<JobTicket>;
  rejected: string;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
}): Promise<PreFlightReuseOutcome> {
  const { ticket, rejected, checkCurrent, notifyExpired } = options;
  const probe = await ServerApiJobSessionProbeHelpers.probeLiveJobSession({
    expectedUserId: ticket.scope.userId,
    checkCurrent,
  });
  if (
    !checkCurrent() ||
    probe.kind === "crossOwner" ||
    probe.kind === "transient"
  ) {
    return { kind: "done", session: undefined };
  }
  if (probe.kind === "definitiveError") {
    await _notifyExpiredIfCurrent({
      ticket,
      checkCurrent,
      notifyExpired,
      skipLiveCheck: true,
    });
    return { kind: "done", session: undefined };
  }
  if (
    probe.kind === "session" &&
    probe.session.access_token.trim() !== rejected &&
    ServerApiJobSessionProbeHelpers.isSessionUnexpired(probe.session)
  ) {
    return { kind: "done", session: probe.session };
  }
  return { kind: "refresh", preProbed: true };
}

async function _refreshAfterReuseProbe(
  options: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<Session | undefined> {
  const { ticket, rejected, checkCurrent, notifyExpired } = options;
  const pre = await _tryReuseRotatedBearer({
    ticket,
    rejected,
    checkCurrent,
    notifyExpired,
  });
  if (pre.kind === "done") {
    return pre.session;
  }
  return await _runFlightAvoidingRejected({
    ...options,
    preProbed: pre.preProbed,
  });
}

async function _runFlightAvoidingRejected(
  options: Readonly<JobRefreshFlightContext & { preProbed: boolean }>,
): Promise<Session | undefined> {
  const {
    ticket,
    flightKey,
    rejected,
    checkCurrent,
    notifyExpired,
    preProbed,
  } = options;
  const joined = await _joinOrStartActualRefresh({
    ticket,
    flightKey,
    checkCurrent,
    notifyExpired,
    skipPreProbe: preProbed,
  });
  if (!checkCurrent()) {
    return undefined;
  }
  if (
    joined !== undefined &&
    rejected !== undefined &&
    joined.access_token.trim() === rejected
  ) {
    return await _joinOrStartActualRefresh({
      ticket,
      flightKey,
      checkCurrent,
      notifyExpired,
      skipPreProbe: false,
    });
  }
  return joined;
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
  return _runFlightAvoidingRejected({ ...context, preProbed: false });
}

/**
 * Same-scope single-flight web session refresh helpers used exclusively by
 * `ServerApiSessionRefresher.refreshForJobs`.
 */
export const ServerApiJobRefreshHelpers = {
  /** Resets tracked per-scope expiry notifications when the handler changes. */
  resetExpiredScopes: (): void => {
    expiredRevisionsByScope = new WeakMap();
  },
  /** Executes the scoped single-flight web refresh for background jobs. */
  refreshForJobs: _refreshForJobs,
};
