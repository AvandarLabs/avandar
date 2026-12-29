/**
 * Synchronous scope retirement, suspension, StrictMode replay, synchronous
 * remount retirement, and full teardown tests for `useBackgroundJobLifecycle`.
 */
import { QueryClient } from "@tanstack/react-query";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { useBackgroundJobLifecycle } from "@/hooks/jobs/useBackgroundJobLifecycle/useBackgroundJobLifecycle";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  configureLifecycleWebSession,
  getScopeCacheCounts,
  JOB_1,
  makeLifecycleJobModel,
  resetLifecycleSingletons,
  seedLifecycleScopeData,
  signInLifecycleUser,
  trackLifecycleListeners,
  USER_A,
  USER_B,
} from "./useBackgroundJobLifecycle.fixtures";

function _mountLifecycle(queryClient: QueryClient) {
  return renderHook(() => {
    useBackgroundJobLifecycle(queryClient);
  });
}

describe("useBackgroundJobLifecycle", () => {
  beforeEach(resetLifecycleSingletons);
  afterEach(() => {
    resetLifecycleSingletons();
    vi.restoreAllMocks();
  });

  it("synchronously retires scope queries, mutations, leases, and panel entries on sign-out without a mounted shell", async () => {
    let activeUser: string | undefined = USER_A;
    configureLifecycleWebSession({
      getUser: () => {
        return activeUser;
      },
    });
    const queryClient = new QueryClient();
    const hook = _mountLifecycle(queryClient);
    const scopeA = await signInLifecycleUser(USER_A);
    const unrelatedUploadId = JobProgressStore.startJob("Uploading CSV");
    queryClient.setQueryData(["DatasetClient", "keep"], { ok: true });
    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: ["UploadClient", "keep"],
        mutationFn: async () => {},
      })
      .execute(undefined);
    const seeded = seedLifecycleScopeData({ queryClient, scope: scopeA });

    act(() => {
      activeUser = undefined;
      JobSession.observe("SIGNED_OUT", undefined);
    });

    expect(seeded.querySignals[0]?.aborted).toBe(true);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        seeded.activeLease!,
        makeLifecycleJobModel(),
      ),
    ).toBe(false);
    expect(JobProgressStore.getJob(seeded.activeLocalId)).toBeUndefined();
    expect(JobProgressStore.getJob(seeded.terminalLocalId)).toBeUndefined();
    expect(JobProgressStore.getJob(unrelatedUploadId)).toBeDefined();
    expect(getScopeCacheCounts({ queryClient, scope: scopeA })).toEqual({
      queries: 0,
      mutations: 0,
    });
    expect(queryClient.getQueryData(["DatasetClient", "keep"])).toEqual({
      ok: true,
    });
    expect(
      queryClient
        .getMutationCache()
        .findAll({ mutationKey: ["UploadClient", "keep"] }),
    ).toHaveLength(1);
    hook.unmount();
  });

  it("retains confirmed snapshots and cooldown while suspended, cancelling pending reads and stripping active cancel closures", async () => {
    configureLifecycleWebSession({
      getUser: () => {
        return USER_A;
      },
    });
    const queryClient = new QueryClient();
    const hook = _mountLifecycle(queryClient);
    const scopeA = await signInLifecycleUser(USER_A);
    const snap = JobSession.getSnapshot();
    const seeded = seedLifecycleScopeData({ queryClient, scope: scopeA });

    act(() => {
      JobSession.suspend({ scope: scopeA, revision: snap.revision });
    });

    expect(seeded.querySignals[0]?.aborted).toBe(true);
    const retained = WatchedBackgroundJobsStore.get(scopeA, JOB_1);
    expect(retained?.lastRow?.status).toBe("queued");
    expect(retained?.lastWokenAt).toBe(10_000);
    const activeEntry = JobProgressStore.getJob(seeded.activeLocalId);
    expect(activeEntry?.status).toBe("indeterminate");
    const cancelFn =
      activeEntry && "onCancel" in activeEntry
        ? activeEntry.onCancel
        : undefined;
    expect(cancelFn).toBeUndefined();
    expect(JobProgressStore.getJob(seeded.terminalLocalId)).toBeDefined();
    hook.unmount();
  });

  it("retires retiring scope on user switch and releases listeners and state on root teardown without breaking StrictMode", async () => {
    let activeUser: string | undefined = USER_A;
    const eventTarget = new EventTarget();
    const { counts } = trackLifecycleListeners(eventTarget);
    configureLifecycleWebSession({
      getUser: () => {
        return activeUser;
      },
      eventTarget,
    });
    const scopeA = await signInLifecycleUser(USER_A);
    const queryClient = new QueryClient();
    const seededA = seedLifecycleScopeData({ queryClient, scope: scopeA });

    const hook = renderHook(
      () => {
        useBackgroundJobLifecycle(queryClient);
      },
      { wrapper: StrictMode },
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(counts.session).toBe(1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([JOB_1]);
    expect(seededA.querySignals[0]?.aborted).toBe(false);

    activeUser = USER_B;
    const scopeB = await signInLifecycleUser(USER_B);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(getScopeCacheCounts({ queryClient, scope: scopeA })).toEqual({
      queries: 0,
      mutations: 0,
    });

    seedLifecycleScopeData({ queryClient, scope: scopeB });
    hook.unmount();
    expect(counts).toEqual({ window: 0, session: 0 });
    await act(async () => {
      await Promise.resolve();
    });
    expect(WatchedBackgroundJobsStore.activeIds(scopeB)).toEqual([]);
    expect(getScopeCacheCounts({ queryClient, scope: scopeB })).toEqual({
      queries: 0,
      mutations: 0,
    });
  });

  it("retires a store-only prior scope when synchronously remounted on the same QueryClient after a scope change", async () => {
    let activeUser: string | undefined = USER_A;
    configureLifecycleWebSession({
      getUser: () => {
        return activeUser;
      },
    });
    const queryClient = new QueryClient();
    const firstMount = _mountLifecycle(queryClient);
    const scopeA = await signInLifecycleUser(USER_A);
    WatchedBackgroundJobsStore.follow(scopeA, JOB_1);

    // Unmount, transition JobSession out of scopeA, and remount synchronously
    // on the same QueryClient before the queued teardown microtask flushes.
    firstMount.unmount();
    activeUser = undefined;
    JobSession.observe("SIGNED_OUT", undefined);
    const secondMount = _mountLifecycle(queryClient);

    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    secondMount.unmount();
  });
});
