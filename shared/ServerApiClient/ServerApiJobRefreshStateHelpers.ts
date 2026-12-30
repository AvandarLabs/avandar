import { ServerApiJobSessionProbeHelpers } from "$/ServerApiClient/ServerApiJobSessionProbeHelpers.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { Session } from "@supabase/supabase-js";

/** Shared per-call flight metadata passed across job refresh helpers. */
export type JobRefreshFlightContext = {
  ticket: Readonly<JobTicket>;
  flightKey: string;
  rejected?: string;
  checkCurrent: () => boolean;
  notifyExpired: () => void;
};

type InFlightRefreshEntry = {
  promise: Promise<Session | undefined>;
  attemptedToken?: string;
  waiters: Set<() => boolean>;
  abandoned: boolean;
};

type RunRefreshFlight = (options: {
  onObservedToken: (observedToken: string) => void;
  isAnyWaiterCurrent: () => boolean;
}) => Promise<Session | undefined>;

const inFlightJobRefreshes = new Map<string, InFlightRefreshEntry>();
const activeReuseProbesByKey = new Map<string, number>();
const completedFlightsByKey = new Map<
  string,
  { seq: number; attemptedToken?: string; session: Session | undefined }
>();
const expiredScopeKeys = new Set<string>();

async function _notifyExpiredIfCurrent(
  options: Readonly<{
    context: Readonly<JobRefreshFlightContext>;
    skipLiveCheck: boolean;
  }>,
): Promise<void> {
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

function _hasAnyCurrentWaiter(waiters: ReadonlySet<() => boolean>): boolean {
  return Array.from(waiters).some((check) => {
    return check();
  });
}

function _createWaiterTracker(initialWaiter: () => boolean): {
  waiters: Set<() => boolean>;
  isAnyWaiterCurrent: () => boolean;
  wasAbandoned: (settledSession: Session | undefined) => boolean;
} {
  const waiters = new Set<() => boolean>([initialWaiter]);
  let sawZeroWaiters = false;
  const isAnyWaiterCurrent = (): boolean => {
    const live = _hasAnyCurrentWaiter(waiters);
    if (!live) {
      sawZeroWaiters = true;
    }
    return live;
  };
  return {
    waiters,
    isAnyWaiterCurrent,
    wasAbandoned: (settledSession) => {
      return (
        settledSession === undefined &&
        (sawZeroWaiters || !isAnyWaiterCurrent())
      );
    },
  };
}

function _recordCompletedFlight(options: {
  flightKey: string;
  entry: InFlightRefreshEntry;
  settledSession: Session | undefined;
  abandoned: boolean;
}): void {
  const { flightKey, entry, settledSession, abandoned } = options;
  entry.abandoned = abandoned;
  if ((activeReuseProbesByKey.get(flightKey) ?? 0) > 0) {
    const priorSeq = completedFlightsByKey.get(flightKey)?.seq ?? 0;
    completedFlightsByKey.set(flightKey, {
      seq: priorSeq + 1,
      attemptedToken: abandoned ? undefined : entry.attemptedToken,
      session: abandoned ? undefined : settledSession,
    });
  }
  if (inFlightJobRefreshes.get(flightKey) === entry) {
    inFlightJobRefreshes.delete(flightKey);
  }
  entry.waiters.clear();
}

function _startEntry(options: {
  context: Readonly<JobRefreshFlightContext>;
  runFlight: RunRefreshFlight;
}): InFlightRefreshEntry {
  const { context, runFlight } = options;
  const { flightKey } = context;
  const tracker = _createWaiterTracker(context.checkCurrent);
  const entry: InFlightRefreshEntry = {
    promise: Promise.resolve(undefined),
    attemptedToken: context.rejected,
    waiters: tracker.waiters,
    abandoned: false,
  };
  let settledSession: Session | undefined = undefined;
  const flight = runFlight({
    onObservedToken: (observedToken) => {
      if (entry.attemptedToken === undefined) {
        entry.attemptedToken = observedToken;
      }
    },
    isAnyWaiterCurrent: tracker.isAnyWaiterCurrent,
  })
    .then((session) => {
      settledSession = session;
      return session;
    })
    .finally(() => {
      const abandoned = tracker.wasAbandoned(settledSession);
      _recordCompletedFlight({ flightKey, entry, settledSession, abandoned });
    });
  entry.promise = flight;
  inFlightJobRefreshes.set(flightKey, entry);
  return entry;
}

function _joinOrStartFlight(
  options: Readonly<{
    context: Readonly<JobRefreshFlightContext>;
    runFlight: RunRefreshFlight;
  }>,
): Promise<{
  session: Session | undefined;
  joinedExisting: boolean;
  abandoned: boolean;
  attemptedToken?: string;
}> {
  const { flightKey, checkCurrent } = options.context;
  const existing = inFlightJobRefreshes.get(flightKey);
  if (existing !== undefined) {
    existing.waiters.add(checkCurrent);
    return existing.promise.then((session) => {
      return {
        session: checkCurrent() ? session : undefined,
        joinedExisting: true,
        abandoned: existing.abandoned,
        attemptedToken: existing.attemptedToken,
      };
    });
  }
  const entry = _startEntry(options);
  return entry.promise.then((session) => {
    return {
      session: checkCurrent() ? session : undefined,
      joinedExisting: false,
      abandoned: entry.abandoned,
      attemptedToken: entry.attemptedToken,
    };
  });
}

function _readCompletedIfAttempted(options: {
  context: Readonly<JobRefreshFlightContext & { rejected: string }>;
  seqBefore: number;
}):
  | { hit: true; session: Session | undefined }
  | { hit: false; advanced: boolean } {
  const { flightKey, rejected, checkCurrent } = options.context;
  if (inFlightJobRefreshes.get(flightKey) !== undefined) {
    return { hit: false, advanced: false };
  }
  const completed = completedFlightsByKey.get(flightKey);
  if (completed === undefined || completed.seq === options.seqBefore) {
    return { hit: false, advanced: false };
  }
  if (completed.attemptedToken === rejected) {
    const isRejected = ServerApiJobSessionProbeHelpers.matchesToken({
      session: completed.session,
      token: rejected,
    });
    return {
      hit: true,
      session: checkCurrent() && !isRejected ? completed.session : undefined,
    };
  }
  return { hit: false, advanced: true };
}

/**
 * In-flight registry, active reuse-probe eviction, and per-scope expiry dedupe
 * state used exclusively by `ServerApiJobRefreshHelpers`.
 */
export const ServerApiJobRefreshStateHelpers = {
  /** Reports whether a flight is currently registered for `flightKey`. */
  hasInFlight: (flightKey: string): boolean => {
    return inFlightJobRefreshes.get(flightKey) !== undefined;
  },
  /** Returns the current completion sequence number for `flightKey`. */
  getCompletedSeq: (flightKey: string): number => {
    return completedFlightsByKey.get(flightKey)?.seq ?? 0;
  },
  /** Increments the active reuse-probe reference count for `flightKey`. */
  beginReuseProbe: (flightKey: string): void => {
    activeReuseProbesByKey.set(
      flightKey,
      (activeReuseProbesByKey.get(flightKey) ?? 0) + 1,
    );
  },
  /** Decrements active probes and evicts completed records when zero remain. */
  endReuseProbe: (flightKey: string): void => {
    const remaining = (activeReuseProbesByKey.get(flightKey) ?? 0) - 1;
    if (remaining <= 0) {
      activeReuseProbesByKey.delete(flightKey);
      completedFlightsByKey.delete(flightKey);
    } else {
      activeReuseProbesByKey.set(flightKey, remaining);
    }
  },
  /** Notifies `onSessionExpired` once per scope/generation when still valid. */
  notifyExpiredIfCurrent: _notifyExpiredIfCurrent,
  /** Joins an active flight or starts and registers one synchronously. */
  joinOrStartFlight: _joinOrStartFlight,
  /** Reads a completed flight if it advanced past `seqBefore` on `rejected`. */
  readCompletedIfAttempted: _readCompletedIfAttempted,
  /** Clears expiry dedupe and completed-flight registries. */
  resetAll: (): void => {
    expiredScopeKeys.clear();
    activeReuseProbesByKey.clear();
    completedFlightsByKey.clear();
  },
  /** Test-only non-secret counts verifying zero retained refresh entries. */
  getRetainedFlightCounts: (): { completed: number; activeProbes: number } => {
    return {
      completed: completedFlightsByKey.size,
      activeProbes: activeReuseProbesByKey.size,
    };
  },
};
