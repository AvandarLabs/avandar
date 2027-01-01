import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { forJobSession } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryClient } from "@tanstack/react-query";

const DISCOVERY_RETRY_DELAY_MS = 30_000;
const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;

type DiscoveryEntry = {
  ticketKey: string;
  ticket: JobTicket;
  queryClient: QueryClient;
  subscribers: Set<symbol>;
  inFlight: { controller: AbortController; promise: Promise<void> } | undefined;
  retryTimer: ReturnType<typeof setTimeout> | undefined;
  unsubscribeSession: (() => void) | undefined;
  orphanCheckScheduled: boolean;
};

type DiscoveryEntries = Map<string, DiscoveryEntry>;
type EntryPair = { entries: DiscoveryEntries; entry: DiscoveryEntry };
type FlightResultOptions = EntryPair & { controller: AbortController };

const entriesByClient = new WeakMap<QueryClient, DiscoveryEntries>();

function _getEntries(queryClient: QueryClient): DiscoveryEntries {
  const existing = entriesByClient.get(queryClient);
  if (existing !== undefined) {
    return existing;
  }
  const created: DiscoveryEntries = new Map();
  entriesByClient.set(queryClient, created);
  return created;
}

function _isTicketReady(ticket: Readonly<JobTicket>): boolean {
  return (
    !JobSession.isTransitioning() &&
    JobSession.getSnapshot().state === "ready" &&
    JobSession.isCurrent(ticket.scope, ticket.revision)
  );
}

function _clearRetryTimer(entry: DiscoveryEntry): void {
  if (entry.retryTimer !== undefined) {
    clearTimeout(entry.retryTimer);
    entry.retryTimer = undefined;
  }
  entry.unsubscribeSession?.();
  entry.unsubscribeSession = undefined;
}

function _removeIfIdle({ entries, entry }: EntryPair): void {
  if (entries.get(entry.ticketKey) === entry && entry.inFlight === undefined) {
    entries.delete(entry.ticketKey);
  }
}

function _hasOtherInFlightForScope({ entries, entry }: EntryPair): boolean {
  return Array.from(entries.values()).some((other) => {
    const same = scopeHelpers.isSameScope({
      first: other.ticket.scope,
      second: entry.ticket.scope,
    });
    return other !== entry && other.inFlight !== undefined && same;
  });
}

function _abortAndRemoveEntry({ entries, entry }: EntryPair): void {
  _clearRetryTimer(entry);
  const activeFlight = entry.inFlight;
  entry.inFlight = undefined;
  if (entries.get(entry.ticketKey) === entry) {
    entries.delete(entry.ticketKey);
  }
  if (activeFlight === undefined) {
    return;
  }
  activeFlight.controller.abort();
  if (!_hasOtherInFlightForScope({ entries, entry })) {
    const queryKey = BackgroundJobKeys.unfinished(entry.ticket.scope);
    void entry.queryClient.cancelQueries({ queryKey, exact: true });
  }
}

function _abortSupersededForScope(options: {
  entries: DiscoveryEntries;
  ticket: Readonly<JobTicket>;
}): void {
  const { entries, ticket } = options;
  Array.from(entries.values()).forEach((existing) => {
    const same = scopeHelpers.isSameScope({
      first: existing.ticket.scope,
      second: ticket.scope,
    });
    if (existing.ticket.revision !== ticket.revision && same) {
      _abortAndRemoveEntry({ entries, entry: existing });
    }
  });
}

function _followDiscoveredJobs(options: {
  ticket: Readonly<JobTicket>;
  jobs: readonly BackgroundJob.T[];
  startedAtSequence: number;
}): void {
  const { ticket, jobs, startedAtSequence } = options;
  const owner = ticket.scope.userId.toLowerCase();
  const seenIds = new Set<string>();
  jobs.forEach((job) => {
    const idKey = scopeHelpers.normalizeJobId(job.id);
    if (
      job.createdBy.toLowerCase() !== owner ||
      !BackgroundJobPolling.isActive(job) ||
      seenIds.has(idKey)
    ) {
      return;
    }
    seenIds.add(idKey);
    WatchedBackgroundJobsStore.follow(ticket.scope, job.id, {
      startedAtSequence,
    });
  });
}

function _scheduleRetry({ entries, entry }: EntryPair): void {
  const ready = entry.subscribers.size > 0 && _isTicketReady(entry.ticket);
  if (entry.retryTimer !== undefined || !ready) {
    return;
  }
  entry.unsubscribeSession = JobSession.subscribe(
    () => {
      if (!_isTicketReady(entry.ticket)) {
        _clearRetryTimer(entry);
        _removeIfIdle({ entries, entry });
      }
    },
    { passive: true },
  );
  entry.retryTimer = setTimeout(() => {
    _clearRetryTimer(entry);
    const active =
      entries.get(entry.ticketKey) === entry &&
      entry.subscribers.size > 0 &&
      _isTicketReady(entry.ticket);
    if (!active) {
      _removeIfIdle({ entries, entry });
      return;
    }
    _startFlight({ entries, entry });
  }, DISCOVERY_RETRY_DELAY_MS);
}

function _onFlightSuccess(
  options: FlightResultOptions & {
    jobs: readonly BackgroundJob.T[];
    startedAtSequence: number;
  },
): void {
  const { entries, entry, controller, jobs, startedAtSequence } = options;
  if (entry.inFlight?.controller === controller) {
    entry.inFlight = undefined;
  }
  _removeIfIdle({ entries, entry });
  const canDeliver =
    !controller.signal.aborted &&
    entry.subscribers.size > 0 &&
    _isTicketReady(entry.ticket);
  if (canDeliver) {
    _followDiscoveredJobs({ ticket: entry.ticket, jobs, startedAtSequence });
  }
}

function _onFlightError(
  options: FlightResultOptions & { caught: unknown },
): void {
  const { entries, entry, controller, caught } = options;
  if (entry.inFlight?.controller === controller) {
    entry.inFlight = undefined;
  }
  if (caught instanceof SessionExpiredError) {
    JobSession.suspend(entry.ticket);
    _removeIfIdle({ entries, entry });
    return;
  }
  const nonRetryable =
    caught instanceof BackgroundJobClientError &&
    (caught.kind === "stale" || caught.kind === "unavailable");
  const canRetry =
    !controller.signal.aborted &&
    !nonRetryable &&
    entry.subscribers.size > 0 &&
    _isTicketReady(entry.ticket);
  if (!canRetry) {
    _removeIfIdle({ entries, entry });
    return;
  }
  _scheduleRetry({ entries, entry });
}

function _runDiscoveryQuery(options: {
  ticket: Readonly<JobTicket>;
  controller: AbortController;
  querySignal: AbortSignal;
}): Promise<BackgroundJob.T[]> {
  const { ticket, controller, querySignal } = options;
  const onQueryAbort = (): void => {
    controller.abort();
  };
  if (querySignal.aborted) {
    controller.abort();
  } else {
    querySignal.addEventListener("abort", onQueryAbort, { once: true });
  }
  return forJobSession(ticket, controller.signal)
    .getUnfinishedForCurrentUser()
    .then((rows) => {
      if (controller.signal.aborted || !_isTicketReady(ticket)) {
        throw new BackgroundJobClientError("stale");
      }
      return rows;
    })
    .finally(() => {
      querySignal.removeEventListener("abort", onQueryAbort);
    });
}

function _startFlight({ entries, entry }: EntryPair): void {
  const controller = new AbortController();
  const startedAtSequence = WatchedBackgroundJobsStore.getRetirementSequence();
  const promise = entry.queryClient
    .fetchQuery({
      /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
         Keyed by owner scope only so pause/recovery shares the cache entry.
         Ticket revision and per-flight controller stay out of the key. */
      queryKey: BackgroundJobKeys.unfinished(entry.ticket.scope),
      queryFn: ({ signal }) => {
        const input = { ticket: entry.ticket, controller, querySignal: signal };
        return _runDiscoveryQuery(input);
      },
      meta: BACKGROUND_JOB_QUERY_META,
      staleTime: 0,
      retry: false,
      networkMode: "always",
    })
    .then(
      (jobs) => {
        _onFlightSuccess({
          entries,
          entry,
          controller,
          jobs,
          startedAtSequence,
        });
      },
      (caught: unknown) => {
        _onFlightError({ entries, entry, controller, caught });
      },
    );
  entry.inFlight = { controller, promise };
}

function _getOrCreateEntry(options: {
  entries: DiscoveryEntries;
  queryClient: QueryClient;
  ticket: JobTicket;
}): DiscoveryEntry {
  const { entries, queryClient, ticket } = options;
  const scopeKey = scopeHelpers.makeScopeKey(ticket.scope);
  const ticketKey = `${scopeKey}:${ticket.revision}`;
  const existing = entries.get(ticketKey);
  if (existing !== undefined) {
    return existing;
  }
  const created: DiscoveryEntry = {
    ticketKey,
    ticket,
    queryClient,
    subscribers: new Set<symbol>(),
    inFlight: undefined,
    retryTimer: undefined,
    unsubscribeSession: undefined,
    orphanCheckScheduled: false,
  };
  entries.set(ticketKey, created);
  return created;
}

function _detachSubscriber(options: EntryPair & { token: symbol }): void {
  const { entries, entry, token } = options;
  if (!entry.subscribers.delete(token) || entry.subscribers.size > 0) {
    return;
  }
  _clearRetryTimer(entry);
  if (entry.inFlight === undefined) {
    _removeIfIdle({ entries, entry });
    return;
  }
  if (!_isTicketReady(entry.ticket)) {
    _abortAndRemoveEntry({ entries, entry });
    return;
  }
  if (!entry.orphanCheckScheduled) {
    entry.orphanCheckScheduled = true;
    queueMicrotask(() => {
      entry.orphanCheckScheduled = false;
      if (entry.subscribers.size === 0) {
        _abortAndRemoveEntry({ entries, entry });
      }
    });
  }
}

function _attach(options: {
  queryClient: QueryClient;
  ticket: Readonly<JobTicket>;
}): () => void {
  const { queryClient } = options;
  const scope = BackgroundJobKeys.scope(options.ticket.scope)[1];
  const revision = options.ticket.revision === 0 ? 0 : options.ticket.revision;
  const ticket: JobTicket = Object.freeze({ scope, revision });
  const entries = _getEntries(queryClient);
  _abortSupersededForScope({ entries, ticket });
  const entry = _getOrCreateEntry({ entries, queryClient, ticket });
  const token = Symbol("discoverySubscriber");
  entry.subscribers.add(token);
  if (entry.inFlight === undefined && entry.retryTimer === undefined) {
    _startFlight({ entries, entry });
  }
  return () => {
    _detachSubscriber({ entries, entry, token });
  };
}

/**
 * Coalesced, revision-fenced unfinished-job discovery coordinator with
 * StrictMode remount coalescing, microtask orphan abort, and bounded 30 s
 * transient retry used exclusively by `BackgroundJobsReattacher`.
 */
export const BackgroundJobsDiscoveryHelpers = {
  /** Subscribes one mounted reattacher to coalesced discovery for `ticket`. */
  attach: _attach,
};
