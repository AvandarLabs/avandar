import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { ServerApiJobSessionProbeHelpers } from "$/ServerApiClient/ServerApiJobSessionProbeHelpers.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { Session } from "@supabase/supabase-js";

/**
 * Optional settings for {@link ServerApiSessionRefresher.refreshForJobs} to
 * reuse an already-rotated bearer or supply a custom current-ticket predicate.
 */
export type JobRefreshOptions = {
  rejectedAccessToken?: string;
  isCurrent?: (ticket: Readonly<JobTicket>) => boolean;
};

type JobRefreshFlightContext = {
  ticket: Readonly<JobTicket>;
  flightKey: string;
  rejected?: string;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
};

type InFlightRefreshEntry = {
  promise: Promise<Session | undefined>;
  attemptedToken?: string;
};

const inFlightJobRefreshes = new Map<string, InFlightRefreshEntry>();
const completedFlightsByKey = new Map<
  string,
  { seq: number; attemptedToken?: string; session: Session | undefined }
>();
const expiredScopeKeys = new Set<string>();

function _matchesRejected(options: {
  session: Session | undefined;
  rejected?: string;
}): boolean {
  const { session, rejected } = options;
  return (
    rejected !== undefined &&
    session !== undefined &&
    session.access_token.trim() === rejected
  );
}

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
  try {
    notifyExpired();
  } catch {
    // Isolate app-layer expiry callback failures from refresh resolution.
  }
}

async function _probeLiveAndHandleDefinitive(
  context: Readonly<JobRefreshFlightContext>,
): Promise<
  { kind: "stop" } | { kind: "empty" } | { kind: "session"; session: Session }
> {
  const probe = await ServerApiJobSessionProbeHelpers.probeLiveJobSession({
    expectedUserId: context.ticket.scope.userId,
    checkCurrent: context.checkCurrent,
  });
  if (
    !context.checkCurrent() ||
    probe.kind === "crossOwner" ||
    probe.kind === "transient"
  ) {
    return { kind: "stop" };
  }
  if (probe.kind === "definitiveError") {
    await _notifyExpiredIfCurrent({ context, skipLiveCheck: true });
    return { kind: "stop" };
  }
  return probe;
}

async function _executeActualRefresh(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipPreProbe: boolean;
  onObservedToken: (observedToken: string) => void;
}): Promise<Session | undefined> {
  const { context, skipPreProbe, onObservedToken } = options;
  if (!context.checkCurrent()) {
    return undefined;
  }
  let effectiveContext = context;
  if (!skipPreProbe) {
    const probe = await _probeLiveAndHandleDefinitive(context);
    if (probe.kind === "stop" || !context.checkCurrent()) {
      return undefined;
    }
    if (probe.kind === "session" && context.rejected === undefined) {
      const observedToken = probe.session.access_token.trim();
      onObservedToken(observedToken);
      effectiveContext = { ...context, rejected: observedToken };
    }
  }
  try {
    const rawReply: unknown = await AvaSupabase.db().auth.refreshSession();
    if (!effectiveContext.checkCurrent()) {
      return undefined;
    }
    const classified = ServerApiJobSessionProbeHelpers.classifyRefreshReply({
      rawReply,
      expectedUserId: effectiveContext.ticket.scope.userId,
    });
    if (classified.kind === "definitiveRejection") {
      await _notifyExpiredIfCurrent({
        context: effectiveContext,
        skipLiveCheck: false,
      });
    }
    return classified.kind === "session" ? classified.session : undefined;
  } catch {
    return undefined;
  }
}

function _startActualRefreshEntry(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipPreProbe: boolean;
}): InFlightRefreshEntry {
  const { context, skipPreProbe } = options;
  const { flightKey } = context;
  const entry: InFlightRefreshEntry = {
    promise: Promise.resolve(undefined),
    attemptedToken: context.rejected,
  };
  let settledSession: Session | undefined = undefined;
  const flight = _executeActualRefresh({
    context,
    skipPreProbe,
    onObservedToken: (observedToken) => {
      if (entry.attemptedToken === undefined) {
        entry.attemptedToken = observedToken;
      }
    },
  })
    .then((session) => {
      settledSession = session;
      return session;
    })
    .finally(() => {
      const priorSeq = completedFlightsByKey.get(flightKey)?.seq ?? 0;
      completedFlightsByKey.set(flightKey, {
        seq: priorSeq + 1,
        attemptedToken: entry.attemptedToken,
        session: settledSession,
      });
      if (inFlightJobRefreshes.get(flightKey) === entry) {
        inFlightJobRefreshes.delete(flightKey);
      }
    });
  entry.promise = flight;
  inFlightJobRefreshes.set(flightKey, entry);
  return entry;
}

function _joinOrStartActualRefresh(options: {
  context: Readonly<JobRefreshFlightContext>;
  skipPreProbe: boolean;
}): Promise<{
  session: Session | undefined;
  joinedExisting: boolean;
  attemptedToken?: string;
}> {
  const { flightKey, checkCurrent } = options.context;
  const existing = inFlightJobRefreshes.get(flightKey);
  if (existing !== undefined) {
    return existing.promise.then((session) => {
      return {
        session: checkCurrent() ? session : undefined,
        joinedExisting: true,
        attemptedToken: existing.attemptedToken,
      };
    });
  }
  const entry = _startActualRefreshEntry(options);
  return entry.promise.then((session) => {
    return {
      session,
      joinedExisting: false,
      attemptedToken: entry.attemptedToken,
    };
  });
}

async function _tryReuseRotatedBearer(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<
  | { kind: "done"; session: Session | undefined }
  | { kind: "refresh"; preProbed: boolean }
> {
  const probe = await _probeLiveAndHandleDefinitive(context);
  if (probe.kind === "stop") {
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
    outcome.attemptedToken !== rejected &&
    _matchesRejected({ session: outcome.session, rejected })
  ) {
    outcome = await _joinOrStartActualRefresh({ context, skipPreProbe: false });
    if (!checkCurrent()) {
      return undefined;
    }
  }
  return _matchesRejected({ session: outcome.session, rejected })
    ? undefined
    : outcome.session;
}

async function _refreshAfterReuseProbe(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<Session | undefined> {
  const { flightKey, rejected, checkCurrent } = context;
  const seqBefore = completedFlightsByKey.get(flightKey)?.seq ?? 0;
  let pre = await _tryReuseRotatedBearer(context);
  if (
    pre.kind === "refresh" &&
    inFlightJobRefreshes.get(flightKey) === undefined
  ) {
    const completed = completedFlightsByKey.get(flightKey);
    if (completed !== undefined && completed.seq !== seqBefore) {
      if (completed.attemptedToken === rejected) {
        return checkCurrent() &&
          !_matchesRejected({ session: completed.session, rejected })
          ? completed.session
          : undefined;
      }
      pre = await _tryReuseRotatedBearer(context);
    }
  }
  return pre.kind === "done"
    ? pre.session
    : await _runFlightAvoidingRejected({ context, preProbed: pre.preProbed });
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
  return rejected !== undefined &&
    inFlightJobRefreshes.get(flightKey) === undefined
    ? _refreshAfterReuseProbe({ ...context, rejected })
    : _runFlightAvoidingRejected({ context, preProbed: false });
}

/**
 * Same-scope single-flight web session refresh helpers used exclusively by
 * `ServerApiSessionRefresher.refreshForJobs`.
 */
export const ServerApiJobRefreshHelpers = {
  /** Resets tracked per-scope expiry and completed flight state. */
  resetExpiredScopes: (): void => {
    expiredScopeKeys.clear();
    completedFlightsByKey.clear();
  },
  /** Executes the scoped single-flight web refresh for background jobs. */
  refreshForJobs: _refreshForJobs,
};
