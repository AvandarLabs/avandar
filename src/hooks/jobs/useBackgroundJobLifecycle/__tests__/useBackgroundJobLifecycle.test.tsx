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

function _createNoGcQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
}

describe("useBackgroundJobLifecycle", () => {
  beforeEach(resetLifecycleSingletons);
  afterEach(() => {
    resetLifecycleSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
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

  it("subscribes passively so expired web and offline-cached desktop sessions avoid forced refresh and timers while sign-out clears scope", async () => {
    vi.useFakeTimers();
    const now = 10_000;
    const webTarget = new EventTarget();
    const webRefresh = vi.fn(async () => {
      return { kind: "failed" as const };
    });
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return true;
      },
      eventTarget: webTarget,
      waitForPlatform: async () => {
        return "web";
      },
      isDesktopHost: () => {
        return false;
      },
      readWebSession: async () => {
        return { kind: "session", userId: USER_A, expiresAt: now - 1_000 };
      },
      refreshWebSession: webRefresh,
    });
    const queryClient = _createNoGcQueryClient();
    const hook = _mountLifecycle(queryClient);
    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });

    await act(async () => {
      JobSession.observe("SIGNED_IN", USER_A);
      await vi.advanceTimersByTimeAsync(0);
    });
    const webScope = JobSession.getSnapshot().scope!;
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(webRefresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
      webTarget.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(webRefresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    seedLifecycleScopeData({ queryClient, scope: webScope });
    act(() => {
      JobSession.observe("SIGNED_OUT", undefined);
    });
    expect(WatchedBackgroundJobsStore.activeIds(webScope)).toEqual([]);
    expect(getScopeCacheCounts({ queryClient, scope: webScope })).toEqual({
      queries: 0,
      mutations: 0,
    });
    detachRoot();
    hook.unmount();

    // Desktop offline-cached session with lifecycle mounted and no shell.
    resetLifecycleSingletons();
    const desktopTarget = new EventTarget();
    const recoverCalls: string[] = [];
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return true;
      },
      eventTarget: desktopTarget,
      waitForPlatform: async () => {
        return "desktop";
      },
      isDesktopHost: () => {
        return true;
      },
      callDesktopSession: async (request) => {
        if (request.kind === "recover") {
          recoverCalls.push(request.kind);
        }
        return {
          kind: "session",
          owner: { userId: USER_A, generation: 1 },
          mode: "offline-cached",
          expiresAt: now + 60_000,
        };
      },
    });
    const desktopClient = _createNoGcQueryClient();
    const desktopHook = _mountLifecycle(desktopClient);
    const detachDesktopRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    await act(async () => {
      JobSession.observe("SIGNED_IN", USER_A);
      await vi.advanceTimersByTimeAsync(0);
    });
    const desktopScope = JobSession.getSnapshot().scope!;
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(recoverCalls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
      desktopTarget.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(recoverCalls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);

    seedLifecycleScopeData({ queryClient: desktopClient, scope: desktopScope });
    act(() => {
      JobSession.observe("SIGNED_OUT", undefined);
    });
    expect(WatchedBackgroundJobsStore.activeIds(desktopScope)).toEqual([]);
    expect(
      getScopeCacheCounts({ queryClient: desktopClient, scope: desktopScope }),
    ).toEqual({ queries: 0, mutations: 0 });
    detachDesktopRoot();
    desktopHook.unmount();
    vi.useRealTimers();
  });
});
