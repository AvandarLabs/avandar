/**
 * Synchronous scope retirement, suspension, StrictMode replay, and full
 * teardown tests for `useBackgroundJobLifecycle`.
 */
import { QueryClient } from "@tanstack/react-query";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useBackgroundJobLifecycle } from "@/hooks/jobs/useBackgroundJobLifecycle/useBackgroundJobLifecycle";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { ReactNode } from "react";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "55555555-5555-4555-8555-555555555555";
const JOB_1 = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const JOB_2 = "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;
const FUTURE_MS = 9_999_999_999_000;

function _makeModel(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({
      id: JOB_1,
      created_by: USER_A,
      status: "running",
      ...overrides,
    }),
  );
}

function _configureWebSession(options: {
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

async function _signIn(userId: string): Promise<JobScope> {
  await act(async () => {
    JobSession.observe("SIGNED_IN", userId);
    await JobSession.recheck();
  });
  return JobSession.getSnapshot().scope!;
}

function _seedScopeData(options: {
  queryClient: QueryClient;
  scope: JobScope;
}) {
  const { queryClient, scope } = options;
  WatchedBackgroundJobsStore.follow(scope, JOB_1);
  WatchedBackgroundJobsStore.claim(scope, JOB_1, "sub-a");
  const activeLease = WatchedBackgroundJobsStore.beginRead(scope, JOB_1);
  if (activeLease) {
    WatchedBackgroundJobsStore.acceptRead(
      activeLease,
      _makeModel({ status: "queued" }),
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
  const querySignals: AbortSignal[] = [];
  void queryClient
    .fetchQuery({
      queryKey: BackgroundJobKeys.unfinished(scope),
      queryFn: ({ signal }) => {
        querySignals.push(signal);
        return new Promise(() => {});
      },
      retry: false,
    })
    .catch(() => {});
  queryClient.setQueryData(BackgroundJobKeys.byId(scope, JOB_1), {
    kind: "confirmed",
    row: _makeModel(),
    sequence: 1,
  });
  const cache = queryClient.getMutationCache();
  const scopeKey = BackgroundJobKeys.scope(scope);
  void cache
    .build(queryClient, {
      mutationKey: [...scopeKey, "cancel", JOB_1],
      mutationFn: async () => {},
    })
    .execute(undefined);
  void cache
    .build(queryClient, {
      mutationKey: [...scopeKey, "cancel", JOB_2],
      mutationFn: () => {
        return new Promise(() => {});
      },
    })
    .execute(undefined);
  return { activeLease, activeLocalId, terminalLocalId, querySignals };
}

function _resetSingletons(): void {
  WatchedBackgroundJobsStore.__resetForTests();
  JobSession.__resetForTests();
  JobProgressStore.getAllJobs().forEach(({ id }) => {
    JobProgressStore.finishJob(id);
  });
}

function _trackListeners(eventTarget: EventTarget): {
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
  vi.spyOn(JobSession, "subscribe").mockImplementation((listener) => {
    counts.session += 1;
    const unsub = origSub(listener);
    return () => {
      counts.session -= 1;
      unsub();
    };
  });
  return { counts };
}

describe("useBackgroundJobLifecycle", () => {
  beforeEach(_resetSingletons);
  afterEach(() => {
    _resetSingletons();
    vi.restoreAllMocks();
  });

  it("synchronously retires scope queries, mutations, leases, and panel entries on sign-out without a mounted shell", async () => {
    let activeUser: string | undefined = USER_A;
    _configureWebSession({
      getUser: () => {
        return activeUser;
      },
    });
    const queryClient = new QueryClient();
    const hook = renderHook(() => {
      useBackgroundJobLifecycle(queryClient);
    });
    const scopeA = await _signIn(USER_A);
    const unrelatedUploadId = JobProgressStore.startJob("Uploading CSV");
    queryClient.setQueryData(["DatasetClient", "keep"], { ok: true });
    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: ["UploadClient", "keep"],
        mutationFn: async () => {},
      })
      .execute(undefined);
    const seeded = _seedScopeData({ queryClient, scope: scopeA });
    const scopeKeyA = BackgroundJobKeys.scope(scopeA);

    act(() => {
      activeUser = undefined;
      JobSession.observe("SIGNED_OUT", undefined);
    });

    expect(seeded.querySignals[0]?.aborted).toBe(true);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      WatchedBackgroundJobsStore.acceptRead(seeded.activeLease!, _makeModel()),
    ).toBe(false);
    expect(JobProgressStore.getJob(seeded.activeLocalId)).toBeUndefined();
    expect(JobProgressStore.getJob(seeded.terminalLocalId)).toBeUndefined();
    expect(JobProgressStore.getJob(unrelatedUploadId)).toBeDefined();
    expect(
      queryClient.getQueryCache().findAll({ queryKey: scopeKeyA }),
    ).toHaveLength(0);
    expect(queryClient.getQueryData(["DatasetClient", "keep"])).toEqual({
      ok: true,
    });
    expect(
      queryClient.getMutationCache().findAll({ mutationKey: scopeKeyA }),
    ).toHaveLength(0);
    expect(
      queryClient
        .getMutationCache()
        .findAll({ mutationKey: ["UploadClient", "keep"] }),
    ).toHaveLength(1);
    hook.unmount();
  });

  it("retains confirmed snapshots and cooldown while suspended, cancelling pending reads and stripping active cancel closures", async () => {
    _configureWebSession({
      getUser: () => {
        return USER_A;
      },
    });
    const queryClient = new QueryClient();
    const hook = renderHook(() => {
      useBackgroundJobLifecycle(queryClient);
    });
    const scopeA = await _signIn(USER_A);
    const snap = JobSession.getSnapshot();
    const seeded = _seedScopeData({ queryClient, scope: scopeA });

    act(() => {
      JobSession.suspend({ scope: scopeA, revision: snap.revision });
    });

    expect(seeded.querySignals[0]?.aborted).toBe(true);
    const retained = WatchedBackgroundJobsStore.get(scopeA, JOB_1);
    expect(retained?.lastRow?.status).toBe("queued");
    expect(retained?.lastWokenAt).toBe(10_000);
    const activeEntry = JobProgressStore.getJob(seeded.activeLocalId);
    expect(activeEntry?.status).toBe("indeterminate");
    expect(
      activeEntry && "onCancel" in activeEntry
        ? activeEntry.onCancel
        : undefined,
    ).toBeUndefined();
    expect(JobProgressStore.getJob(seeded.terminalLocalId)).toBeDefined();
    hook.unmount();
  });

  it("retires retiring scope on user switch and releases listeners and state on root teardown without breaking StrictMode", async () => {
    let activeUser: string | undefined = USER_A;
    const eventTarget = new EventTarget();
    const { counts } = _trackListeners(eventTarget);
    _configureWebSession({
      getUser: () => {
        return activeUser;
      },
      eventTarget,
    });
    const scopeA = await _signIn(USER_A);
    const queryClient = new QueryClient();
    const seededA = _seedScopeData({ queryClient, scope: scopeA });

    const strictWrapper = ({ children }: Readonly<{ children: ReactNode }>) => {
      return <StrictMode>{children}</StrictMode>;
    };
    const hook = renderHook(
      () => {
        useBackgroundJobLifecycle(queryClient);
      },
      { wrapper: strictWrapper },
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(counts.session).toBe(1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([JOB_1]);
    expect(seededA.querySignals[0]?.aborted).toBe(false);

    activeUser = USER_B;
    const scopeB = await _signIn(USER_B);
    const scopeKeyA = BackgroundJobKeys.scope(scopeA);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      queryClient.getQueryCache().findAll({ queryKey: scopeKeyA }),
    ).toHaveLength(0);

    _seedScopeData({ queryClient, scope: scopeB });
    hook.unmount();
    expect(counts.session).toBe(0);
    expect(counts.window).toBe(0);
    await act(async () => {
      await Promise.resolve();
    });
    const scopeKeyB = BackgroundJobKeys.scope(scopeB);
    expect(WatchedBackgroundJobsStore.activeIds(scopeB)).toEqual([]);
    expect(
      queryClient.getQueryCache().findAll({ queryKey: scopeKeyB }),
    ).toHaveLength(0);
  });
});
