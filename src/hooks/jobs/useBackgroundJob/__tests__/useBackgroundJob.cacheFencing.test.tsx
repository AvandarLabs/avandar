/**
 * Cache-write fencing on same-tick retirement, shell-only revoked-scope
 * cleanup, transient `onCancel` stripping, UUID casing normalization, and
 * dataset refresh tests.
 */
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  advanceTimers,
  configureWebJobTransport,
  createJobTestContext,
  DATASET_A_ID,
  getDatasetOutcomeKeys,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  settleDeferred,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobTestContext } from "./useBackgroundJob.fixtures";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

const IDLE_KEY = ["BackgroundJobClient", "idle"] as const;
const HEX_JOB_LOWER_ID =
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;
const HEX_JOB_UPPER_ID =
  "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA" as BackgroundJob.Id;

/**
 * Signs in on the web, where a job read answers `getRow()`, and shows the
 * dataset's found locations. Access to the dataset waits on `access`.
 */
async function _watchDatasetOnWeb(
  context: Readonly<JobTestContext>,
  getRow: () => BackgroundJob.T<"DBRead">,
) {
  configureWebJobTransport({
    userId: USER_A_ID,
    onFetch: async () => {
      return new Response(JSON.stringify([getRow()]), { status: 200 });
    },
  });
  LocationReadScope.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", USER_A_ID);
  await context.harness.activateUser({ userId: USER_A_ID });
  const access = makeDeferred<LocationReadScopeTicket>();
  const authorize = vi
    .spyOn(LocationReadScope, "authorizeDatasetRead")
    .mockReturnValue(access.promise);
  const readFound = vi.fn(async () => {
    return [];
  });
  const hide = new QueryObserver(context.queryClient, {
    queryKey: getDatasetOutcomeKeys(DATASET_A_ID).foundKey,
    queryFn: readFound,
    staleTime: Infinity,
  }).subscribe(() => {});
  const allowed = LocationReadScope.capture({
    userId: USER_A_ID as User.Id,
    workspaceId: makeJobModel().workspaceId,
    datasetId: DATASET_A_ID,
    platform: "web",
  });
  return { access, allowed, authorize, hide, readFound };
}

describe("useBackgroundJob cache fencing and casing regressions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    resetAllJobTestSingletons();
  });
  afterEach(() => {
    resetAllJobTestSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("blocks cache writes when retire races promise settlement", async () => {
    let job2Calls = 0;
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      initialById: ({ jobId }) => {
        if (jobId === JOB_1_ID) {
          return rowsReply(makeJobRow({ status: "succeeded" }));
        }
        job2Calls += 1;
        return job2Calls === 1
          ? rowsReply(makeRunningRow({ id: JOB_2_ID, progress_current: 2 }))
          : rowsReply(makeJobRow({ id: JOB_2_ID, status: "succeeded" }));
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const key1 = BackgroundJobKeys.byId(scope, JOB_1_ID);
    const key2 = BackgroundJobKeys.byId(scope, JOB_2_ID);
    const realAcceptRead = WatchedBackgroundJobsStore.acceptRead;
    const acceptSpy = vi.spyOn(WatchedBackgroundJobsStore, "acceptRead");

    acceptSpy.mockImplementationOnce((lease, readResult) => {
      WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
      return realAcceptRead(lease, readResult);
    });
    const hook1 = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(queryClient.getQueryData(key1)).toBeUndefined();
    hook1.unmount();

    const hook2 = mountJob(JOB_2_ID);
    await advanceTimers(0);
    const confirmed = queryClient.getQueryData(key2);
    expect(confirmed).toMatchObject({ kind: "confirmed", sequence: 1 });
    acceptSpy.mockImplementationOnce((lease, readResult) => {
      WatchedBackgroundJobsStore.retire(scope, JOB_2_ID);
      return realAcceptRead(lease, readResult);
    });
    await advanceTimers(2_000);
    expect(job2Calls).toBe(2);
    expect(queryClient.getQueryData(key2)).toEqual(confirmed);
    expect(onError).not.toHaveBeenCalled();
    hook2.unmount();
  });

  it("removes revoked scope cache entries for shell-only reads", async () => {
    const { queryClient, onError, harness, wrapper } = createJobTestContext({
      initialById: ({ jobId }) => {
        return rowsReply(makeRunningRow({ id: jobId, progress_current: 3 }));
      },
    });
    const scopeA = await harness.activateUser({
      userId: USER_A_ID,
      mainGeneration: 1,
    });
    const shell1 = renderHook(
      () => {
        return useBackgroundJobRead(scopeA, JOB_1_ID, "shell-1");
      },
      { wrapper },
    );
    await act(async () => {
      WatchedBackgroundJobsStore.follow(scopeA, JOB_1_ID);
      WatchedBackgroundJobsStore.claim(scopeA, JOB_1_ID, "shell-1");
      await vi.advanceTimersByTimeAsync(0);
    });
    const keyA = BackgroundJobKeys.byId(scopeA, JOB_1_ID);
    expect(queryClient.getQueryData(keyA)).toMatchObject({ kind: "confirmed" });

    harness.signOut();
    await advanceTimers(0);
    expect(queryClient.getQueryData(keyA)).toBeUndefined();
    expect(
      queryClient
        .getQueryCache()
        .findAll({ queryKey: BackgroundJobKeys.scope(scopeA) }),
    ).toEqual([]);
    shell1.unmount();

    const scopeA2 = await harness.activateUser({
      userId: USER_A_ID,
      mainGeneration: 2,
    });
    const shell2 = renderHook(
      () => {
        return useBackgroundJobRead(scopeA2, JOB_2_ID, "shell-2");
      },
      { wrapper },
    );
    await act(async () => {
      WatchedBackgroundJobsStore.follow(scopeA2, JOB_2_ID);
      WatchedBackgroundJobsStore.claim(scopeA2, JOB_2_ID, "shell-2");
      await vi.advanceTimersByTimeAsync(0);
    });
    const keyA2 = BackgroundJobKeys.byId(scopeA2, JOB_2_ID);
    expect(queryClient.getQueryData(keyA2)).toMatchObject({
      kind: "confirmed",
    });
    await harness.activateUser({ userId: USER_B_ID, mainGeneration: 3 });
    await advanceTimers(0);
    expect(queryClient.getQueryData(keyA2)).toBeUndefined();
    expect(
      queryClient
        .getQueryCache()
        .findAll({ queryKey: BackgroundJobKeys.scope(scopeA2) }),
    ).toEqual([]);
    expect(onError).not.toHaveBeenCalled();
    shell2.unmount();
  });

  it("strips onCancel from the panel entry after a transient read failure", async () => {
    const runningRow = makeRunningRow({
      progress_current: 3,
      progress_total: 6,
    });
    const runningJob = makeJobModel({
      status: "running",
      progress_current: 3,
      progress_total: 6,
      heartbeat_at: runningRow.heartbeat_at,
    });
    let failRead = false;
    const { onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        return failRead
          ? { kind: "failure", reason: "http", status: 500, data: null }
          : rowsReply(runningRow);
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    const onCancel = vi.fn();
    act(() => {
      BackgroundJobProgressMirror.show({
        scope,
        job: runningJob,
        copy: makeProgressCopyFromBackgroundJob({ job: runningJob }),
        onCancel,
      });
    });
    const liveEntryBefore = JobProgressStore.getAllJobs()[0]?.entry;
    expect(
      liveEntryBefore && "onCancel" in liveEntryBefore
        ? liveEntryBefore.onCancel
        : undefined,
    ).toBe(onCancel);

    failRead = true;
    await advanceTimers(2_000);
    const liveEntryAfter = JobProgressStore.getAllJobs()[0]?.entry;
    expect(liveEntryAfter?.background?.feedback).toBe("refresh");
    expect(
      liveEntryAfter && "onCancel" in liveEntryAfter
        ? liveEntryAfter.onCancel
        : undefined,
    ).toBeUndefined();
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("shares one canonical cache entry between upper- and lower-case job IDs", async () => {
    const { queryClient, onError, harness, wrapper } = createJobTestContext({
      showPanel: true,
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    let caseStep = 1;
    harness.state.byIdHandler = () => {
      return rowsReply(
        makeRunningRow({ id: HEX_JOB_LOWER_ID, progress_current: caseStep }),
      );
    };
    const upperHook = renderHook(
      (props: { id: BackgroundJob.Id }) => {
        return useBackgroundJobRead(scope, props.id, "upper-owner");
      },
      { wrapper, initialProps: { id: HEX_JOB_UPPER_ID } },
    );
    const lowerHook = renderHook(
      () => {
        return useBackgroundJobRead(scope, HEX_JOB_LOWER_ID, "lower-other");
      },
      { wrapper },
    );
    await act(async () => {
      WatchedBackgroundJobsStore.follow(scope, HEX_JOB_UPPER_ID);
      WatchedBackgroundJobsStore.claim(scope, HEX_JOB_UPPER_ID, "upper-owner");
      await vi.advanceTimersByTimeAsync(0);
    });
    const canonicalKey = BackgroundJobKeys.byId(scope, HEX_JOB_LOWER_ID);
    expect(queryClient.getQueryData(canonicalKey)).toMatchObject({
      kind: "confirmed",
      sequence: 1,
    });
    caseStep = 2;
    act(() => {
      lowerHook.result.current.reconcile();
    });
    await advanceTimers(0);
    expect(
      WatchedBackgroundJobsStore.get(scope, HEX_JOB_LOWER_ID)?.readSequence,
    ).toBe(2);
    const pendingCase = makeDeferred<JobReply>();
    harness.state.byIdHandler = () => {
      return pendingCase.promise;
    };
    await advanceTimers(2_000);
    const caseSignal = harness.byIdSignals.at(-1);
    expect(caseSignal?.aborted).toBe(false);
    upperHook.rerender({ id: HEX_JOB_LOWER_ID });
    await advanceTimers(0);
    expect(caseSignal?.aborted).toBe(false);
    await settleDeferred(
      pendingCase,
      rowsReply(makeRunningRow({ id: HEX_JOB_LOWER_ID, progress_current: 5 })),
    );
    expect(onError).not.toHaveBeenCalled();
    upperHook.unmount();
    lowerHook.unmount();
  });

  it("never caches data under IDLE_KEY on pre-commit reconcile", async () => {
    const { queryClient, onError, harness, wrapper, mountJob } =
      createJobTestContext({
        initialById: () => {
          return rowsReply(makeRunningRow({ progress_current: 4 }));
        },
      });
    harness.signOut();
    const idlePeer = mountJob(undefined);
    const scopeA: JobScope = {
      platform: "desktop",
      userId: USER_A_ID,
      generation: 1,
      mainGeneration: 1,
    };
    const readHook = renderHook(
      () => {
        return useBackgroundJobRead(scopeA, JOB_1_ID, "shell-idle");
      },
      { wrapper },
    );
    const preCommitReconcile = readHook.result.current.reconcile;
    let triggered = false;
    const unsubscribe = JobSession.subscribe(() => {
      if (!triggered && JobSession.getSnapshot().state === "ready") {
        triggered = true;
        WatchedBackgroundJobsStore.follow(scopeA, JOB_1_ID);
        WatchedBackgroundJobsStore.claim(scopeA, JOB_1_ID, "shell-idle");
        preCommitReconcile();
      }
    });

    await harness.activateUser({ userId: USER_A_ID, mainGeneration: 1 });
    unsubscribe();
    await advanceTimers(0);
    expect(triggered).toBe(true);
    expect(queryClient.getQueryData(IDLE_KEY)).toBeUndefined();
    await act(async () => {
      const idleQuery = queryClient
        .getQueryCache()
        .find({ queryKey: IDLE_KEY, exact: true });
      await idleQuery?.fetch().catch(() => {
        return undefined;
      });
    });
    expect(queryClient.getQueryData(IDLE_KEY)).toBeUndefined();
    harness.signOut();
    await advanceTimers(0);
    expect(queryClient.getQueryData(IDLE_KEY)).toBeUndefined();
    expect(onError).not.toHaveBeenCalled();
    readHook.unmount();
    idlePeer.unmount();
  });

  it.each([
    { seen: "already finished", firstStatus: "succeeded" },
    { seen: "running and then finished", firstStatus: "running" },
  ] as const)(
    "reads the dataset again once when two watchers see a run $seen",
    async ({ firstStatus }) => {
      const context = createJobTestContext();
      let row =
        firstStatus === "running"
          ? makeRunningRow()
          : makeJobRow({ status: firstStatus });
      const { access, allowed, authorize, hide, readFound } =
        await _watchDatasetOnWeb(context, () => {
          return row;
        });

      const first = context.mountJob(JOB_1_ID);
      const second = context.mountJob(JOB_1_ID);
      await advanceTimers(0);
      row = makeJobRow({ status: "succeeded" });
      await advanceTimers(2_000);
      await settleDeferred(access, allowed);

      expect(first.result.current.job?.status).toBe("succeeded");
      expect(second.result.current.job?.status).toBe("succeeded");
      expect(authorize).toHaveBeenCalledTimes(1);
      expect(readFound).toHaveBeenCalledTimes(2);
      expect(context.onError).not.toHaveBeenCalled();
      hide();
      first.unmount();
      second.unmount();
    },
  );

  it("does not read the dataset again after another person signs in", async () => {
    const context = createJobTestContext();
    const { access, allowed, authorize, hide, readFound } =
      await _watchDatasetOnWeb(context, () => {
        return makeJobRow({ status: "succeeded" });
      });
    const hook = context.mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(authorize).toHaveBeenCalledTimes(1);

    configureWebJobTransport({
      userId: USER_B_ID,
      onFetch: async () => {
        return new Response("[]", { status: 200 });
      },
    });
    await context.harness.activateUser({ userId: USER_B_ID });
    await settleDeferred(access, allowed);

    expect(readFound).toHaveBeenCalledTimes(1);
    expect(context.onError).not.toHaveBeenCalled();
    hide();
    hook.unmount();
  });
});
