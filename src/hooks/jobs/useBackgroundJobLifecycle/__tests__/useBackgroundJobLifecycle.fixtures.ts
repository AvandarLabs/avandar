/**
 * Shared session, watched-store, panel, and cache seed fixtures for
 * `useBackgroundJobLifecycle` tests.
 */
import { vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { QueryClient } from "@tanstack/react-query";

/** Primary synthetic user UUID for lifecycle tests. */
export const USER_A = "11111111-1111-4111-8111-111111111111";
/** Secondary synthetic user UUID for account-switch lifecycle tests. */
export const USER_B = "55555555-5555-4555-8555-555555555555";
/** First synthetic background job UUID. */
export const JOB_1 = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
/** Second synthetic background job UUID. */
export const JOB_2 = "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;

const FUTURE_MS = 9_999_999_999_000;

/** Seeded watch lease, panel local IDs, and pending query abort signals. */
export type SeededScopeData = {
  activeLease: WatchedJobLease | undefined;
  activeLocalId: JobId;
  terminalLocalId: JobId;
  querySignals: AbortSignal[];
};

/** Builds a parsed `BackgroundJob.T` model fixture with overrides. */
export function makeLifecycleJobModel(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  const row = createBackgroundJobFixture({
    id: JOB_1,
    created_by: USER_A,
    status: "running",
    ...overrides,
  });
  return BackgroundJobParsers.fromDBReadToModelRead(row);
}

/** Configures web `JobSession` test seams backed by `getUser`. */
export function configureLifecycleWebSession(options: {
  getUser: () => string | undefined;
  eventTarget?: EventTarget;
}): void {
  const read = async () => {
    const userId = options.getUser();
    return userId
      ? { kind: "session" as const, userId, expiresAt: FUTURE_MS }
      : { kind: "signedOut" as const };
  };
  JobSession.__configureForTests({
    now: Date.now,
    isOnline: () => {
      return true;
    },
    eventTarget: options.eventTarget ?? new EventTarget(),
    waitForPlatform: async () => {
      return "web";
    },
    isDesktopHost: () => {
      return false;
    },
    readWebSession: read,
    refreshWebSession: read,
  });
}

/** Signs in `userId` through `JobSession` and returns the ready scope. */
export async function signInLifecycleUser(userId: string): Promise<JobScope> {
  await act(async () => {
    JobSession.observe("SIGNED_IN", userId);
    await JobSession.recheck();
  });
  return JobSession.getSnapshot().scope!;
}

function _seedWatchedAndPanelEntries(
  scope: JobScope,
): Omit<SeededScopeData, "querySignals"> {
  WatchedBackgroundJobsStore.follow(scope, JOB_1);
  WatchedBackgroundJobsStore.claim(scope, JOB_1, "sub-a");
  const activeLease = WatchedBackgroundJobsStore.beginRead(scope, JOB_1);
  if (activeLease) {
    WatchedBackgroundJobsStore.acceptRead(
      activeLease,
      makeLifecycleJobModel({ status: "queued" }),
    );
    WatchedBackgroundJobsStore.reserveWake(activeLease, 10_000);
    WatchedBackgroundJobsStore.settleWake(activeLease);
  }
  const activeLocalId = JobProgressStore.putBackgroundJob(undefined, {
    status: "indeterminate",
    label: "Finding locations",
    onCancel: vi.fn(),
    background: {
      scope,
      jobId: JOB_1,
      copy: { jobType: "geocode_dataset", phase: { kind: "waiting" } },
    },
  });
  WatchedBackgroundJobsStore.bindLocalId(scope, JOB_1, activeLocalId);
  const terminalLocalId = JobProgressStore.putBackgroundJob(undefined, {
    status: "done",
    label: "Finding locations",
    message: "Finished.",
    background: {
      scope,
      jobId: JOB_2,
      copy: { jobType: "geocode_dataset", phase: { kind: "finished" } },
    },
  });
  return { activeLease, activeLocalId, terminalLocalId };
}

function _seedScopeCaches(options: {
  queryClient: QueryClient;
  scope: JobScope;
}): AbortSignal[] {
  const { queryClient, scope } = options;
  const querySignals: AbortSignal[] = [];
  const never = (): Promise<never> => {
    return new Promise(() => {});
  };
  void queryClient
    .fetchQuery({
      queryKey: BackgroundJobKeys.unfinished(scope),
      queryFn: ({ signal }) => {
        querySignals.push(signal);
        return never();
      },
      retry: false,
    })
    .catch(() => {});
  queryClient.setQueryData(BackgroundJobKeys.byId(scope, JOB_1), {
    kind: "confirmed",
    row: makeLifecycleJobModel(),
    sequence: 1,
  });
  const cache = queryClient.getMutationCache();
  const scopeKey = BackgroundJobKeys.scope(scope);
  const doneKey = [...scopeKey, "cancel", JOB_1];
  const pendingKey = [...scopeKey, "cancel", JOB_2];
  void cache
    .build(queryClient, { mutationKey: doneKey, mutationFn: async () => {} })
    .execute(undefined);
  void cache
    .build(queryClient, { mutationKey: pendingKey, mutationFn: never })
    .execute(undefined);
  return querySignals;
}

/** Seeds watches, panel entries, queries, and mutations owned by `scope`. */
export function seedLifecycleScopeData(options: {
  queryClient: QueryClient;
  scope: JobScope;
}): SeededScopeData {
  return {
    ..._seedWatchedAndPanelEntries(options.scope),
    querySignals: _seedScopeCaches(options),
  };
}

/** Clears watched store, `JobSession`, and all `JobProgressStore` entries. */
export function resetLifecycleSingletons(): void {
  WatchedBackgroundJobsStore.__resetForTests();
  JobSession.__resetForTests();
  JobProgressStore.getAllJobs().forEach(({ id }) => {
    JobProgressStore.finishJob(id);
  });
}

/** Tracks live `eventTarget` and `JobSession.subscribe` listener counts. */
export function trackLifecycleListeners(eventTarget: EventTarget): {
  counts: { window: number; session: number };
} {
  const counts = { window: 0, session: 0 };
  const origAdd = eventTarget.addEventListener.bind(eventTarget);
  const origRemove = eventTarget.removeEventListener.bind(eventTarget);
  vi.spyOn(eventTarget, "addEventListener").mockImplementation(
    (type, listener, opts) => {
      counts.window += 1;
      origAdd(type, listener, opts);
    },
  );
  vi.spyOn(eventTarget, "removeEventListener").mockImplementation(
    (type, listener, opts) => {
      counts.window -= 1;
      origRemove(type, listener, opts);
    },
  );
  const origSub = JobSession.subscribe;
  vi.spyOn(JobSession, "subscribe").mockImplementation((listener, options) => {
    counts.session += 1;
    const unsub = origSub(listener, options);
    return () => {
      counts.session -= 1;
      unsub();
    };
  });
  return { counts };
}

/** Returns cached query and mutation counts matching `scope`. */
export function getScopeCacheCounts(options: {
  queryClient: QueryClient;
  scope: JobScope;
}): { queries: number; mutations: number } {
  const key = BackgroundJobKeys.scope(options.scope);
  return {
    queries: options.queryClient.getQueryCache().findAll({ queryKey: key })
      .length,
    mutations: options.queryClient
      .getMutationCache()
      .findAll({ mutationKey: key }).length,
  };
}
