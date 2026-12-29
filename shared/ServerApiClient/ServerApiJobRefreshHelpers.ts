import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { ServerApiJobRefreshStateHelpers } from "$/ServerApiClient/ServerApiJobRefreshStateHelpers.ts";
import { ServerApiJobSessionProbeHelpers } from "$/ServerApiClient/ServerApiJobSessionProbeHelpers.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobRefreshFlightContext } from "$/ServerApiClient/ServerApiJobRefreshStateHelpers.ts";
import type { Session } from "@supabase/supabase-js";

/**
 * Optional settings for {@link ServerApiSessionRefresher.refreshForJobs} to
 * reuse an already-rotated bearer or supply a custom current-ticket predicate.
 */
export type JobRefreshOptions = {
  rejectedAccessToken?: string;
  isCurrent?: (ticket: Readonly<JobTicket>) => boolean;
};

type ReuseProbeOutcome =
  | { kind: "done"; session: Session | undefined }
  | { kind: "refresh" };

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
    await ServerApiJobRefreshStateHelpers.notifyExpiredIfCurrent({
      context,
      skipLiveCheck: true,
    });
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
  const classified =
    await ServerApiJobSessionProbeHelpers.executeRefreshSession({
      expectedUserId: effectiveContext.ticket.scope.userId,
      checkCurrent: effectiveContext.checkCurrent,
    });
  if (classified.kind === "definitiveRejection") {
    await ServerApiJobRefreshStateHelpers.notifyExpiredIfCurrent({
      context: effectiveContext,
      skipLiveCheck: false,
    });
  }
  return classified.kind === "session" ? classified.session : undefined;
}

async function _tryReuseRotatedBearer(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<ReuseProbeOutcome> {
  const probe = await _probeLiveAndHandleDefinitive(context);
  if (probe.kind === "stop" || !context.checkCurrent()) {
    return { kind: "done", session: undefined };
  }
  if (
    probe.kind === "session" &&
    probe.session.access_token.trim() !== context.rejected &&
    ServerApiJobSessionProbeHelpers.isSessionUnexpired(probe.session)
  ) {
    return { kind: "done", session: probe.session };
  }
  return { kind: "refresh" };
}

async function _runFlightAvoidingRejected(options: {
  context: Readonly<JobRefreshFlightContext>;
  preProbed: boolean;
}): Promise<Session | undefined> {
  const { context, preProbed } = options;
  const { rejected, checkCurrent } = context;
  const startFlight = (skipPreProbe: boolean) => {
    return ServerApiJobRefreshStateHelpers.joinOrStartFlight({
      context,
      runFlight: (onObservedToken) => {
        return _executeActualRefresh({
          context,
          skipPreProbe,
          onObservedToken,
        });
      },
    });
  };
  let outcome = await startFlight(preProbed);
  if (!checkCurrent()) {
    return undefined;
  }
  if (
    outcome.joinedExisting &&
    outcome.attemptedToken !== rejected &&
    ServerApiJobSessionProbeHelpers.matchesToken({
      session: outcome.session,
      token: rejected,
    })
  ) {
    outcome = await startFlight(false);
    if (!checkCurrent()) {
      return undefined;
    }
  }
  return ServerApiJobSessionProbeHelpers.matchesToken({
    session: outcome.session,
    token: rejected,
  })
    ? undefined
    : outcome.session;
}

async function _probeReuseWithCoalescing(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<ReuseProbeOutcome> {
  const { flightKey } = context;
  const seqBefore = ServerApiJobRefreshStateHelpers.getCompletedSeq(flightKey);
  let pre = await _tryReuseRotatedBearer(context);
  if (pre.kind !== "refresh") {
    return pre;
  }
  const first = ServerApiJobRefreshStateHelpers.readCompletedIfAttempted({
    context,
    seqBefore,
  });
  if (first.hit) {
    return { kind: "done", session: first.session };
  }
  if (!first.advanced) {
    return pre;
  }
  const seqBeforeReprobe =
    ServerApiJobRefreshStateHelpers.getCompletedSeq(flightKey);
  pre = await _tryReuseRotatedBearer(context);
  if (pre.kind !== "refresh") {
    return pre;
  }
  const second = ServerApiJobRefreshStateHelpers.readCompletedIfAttempted({
    context,
    seqBefore: seqBeforeReprobe,
  });
  return second.hit ? { kind: "done", session: second.session } : pre;
}

async function _refreshAfterReuseProbe(
  context: Readonly<JobRefreshFlightContext & { rejected: string }>,
): Promise<Session | undefined> {
  const { flightKey } = context;
  ServerApiJobRefreshStateHelpers.beginReuseProbe(flightKey);
  try {
    const pre = await _probeReuseWithCoalescing(context);
    if (pre.kind === "done") {
      return context.checkCurrent() ? pre.session : undefined;
    }
    return await _runFlightAvoidingRejected({ context, preProbed: true });
  } finally {
    ServerApiJobRefreshStateHelpers.endReuseProbe(flightKey);
  }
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
    !ServerApiJobRefreshStateHelpers.hasInFlight(flightKey)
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
    ServerApiJobRefreshStateHelpers.resetAll();
  },
  /** Executes the scoped single-flight web refresh for background jobs. */
  refreshForJobs: _refreshForJobs,
  /** Test-only non-secret counts confirming zero retained refresh entries. */
  __getRetainedFlightCountsForTests: (): {
    completed: number;
    activeProbes: number;
  } => {
    return ServerApiJobRefreshStateHelpers.getRetainedFlightCounts();
  },
};
