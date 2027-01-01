/**
 * Polling cadence, StrictMode observer election with shell handover, wake
 * scheduling, terminal display, and exact scoped invalidation tests.
 */
import { focusManager, onlineManager } from "@tanstack/react-query";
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

import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  advanceTimers,
  createJobTestContext,
  DATASET_A_ID,
  DATASET_B_ID,
  getDatasetOutcomeKeys,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  SAVED_LOCATIONS,
  settleDeferred,
  setupDatasetInvalidationTracking,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

const OUTCOME_CASES = [
  ["77777777-7777-4777-8777-777777777701", "running", "failed", true],
  ["77777777-7777-4777-8777-777777777702", "running", "cancelled", true],
  ["77777777-7777-4777-8777-777777777703", "succeeded", undefined, true],
  ["77777777-7777-4777-8777-777777777704", "running", "succeeded", false],
] as const;

describe("useBackgroundJob polling, wakes, and outcome reconciliation", () => {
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

  it("elects one StrictMode observer and hands over to shell", async () => {
    let progress = 1;
    const { queryClient, onError, harness, wrapper, mountJob } =
      createJobTestContext({
        strict: true,
        showPanel: true,
        initialById: () => {
          return rowsReply(
            makeRunningRow({ progress_current: progress, progress_total: 10 }),
          );
        },
      });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const consumerA = mountJob(JOB_1_ID);
    const consumerB = mountJob(JOB_1_ID);
    WatchedBackgroundJobsStore.follow(scope, JOB_1_ID);
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "shell-sub");
    const shellSub = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_1_ID, "shell-sub");
      },
      { wrapper },
    );
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(1);
    expect(WatchedBackgroundJobsStore.activeIds(scope)).toHaveLength(1);
    expect(JobProgressStore.getAllJobs()).toHaveLength(1);
    const panelId = JobProgressStore.getAllJobs()[0]?.id;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await advanceTimers(1_999);
    expect(harness.getById).toHaveBeenCalledTimes(1);
    await advanceTimers(1);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    const key = BackgroundJobKeys.byId(scope, JOB_1_ID);
    const cached = queryClient
      .getQueryCache()
      .find({ queryKey: key, exact: true });
    expect(cached?.meta).toEqual({ persist: false });
    progress = 4;
    consumerA.unmount();
    consumerB.unmount();
    await advanceTimers(0);
    expect(WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.owner).toBe(
      "shell-sub",
    );
    const consumerC = mountJob(JOB_1_ID);
    await advanceTimers(2_000);
    expect(JobProgressStore.getAllJobs()).toHaveLength(1);
    expect(JobProgressStore.getAllJobs()[0]?.id).toBe(panelId);
    expect(consumerC.result.current.job?.progressCurrent).toBe(4);
    expect(onError).not.toHaveBeenCalled();
    consumerC.unmount();
    shellSub.unmount();
    WatchedBackgroundJobsStore.release(scope, JOB_1_ID, "shell-sub");
  });

  it("wakes past the 60 s boundary and stops after reclaim", async () => {
    let row = makeRunningRow({
      attempt_count: 1,
      heartbeat_at: new Date(0).toISOString(),
    });
    const { onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        return rowsReply(row);
      },
    });
    await harness.activateUser({ userId: USER_A_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    await advanceTimers(60_000);
    expect(harness.wakeTimes).toEqual([]);
    await advanceTimers(62_000);
    expect(harness.wakeTimes).toEqual([62_000, 92_000, 122_000]);
    row = makeRunningRow({
      attempt_count: 2,
      heartbeat_at: new Date(124_000).toISOString(),
    });
    await advanceTimers(32_000);
    expect(harness.wakeTimes).toEqual([62_000, 92_000, 122_000]);
    expect(hook.result.current.job?.attemptCount).toBe(2);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("wakes queued or no-hb runs and keeps wake cooldown", async () => {
    const deferredWake = makeDeferred<JobReply>();
    let wakeAttempt = 0;
    const { onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        return rowsReply(makeJobRow({ status: "queued" }));
      },
      initialWake: () => {
        wakeAttempt += 1;
        return wakeAttempt === 1
          ? deferredWake.promise
          : { kind: "failure", reason: "http", status: 502, data: null };
      },
    });
    await harness.activateUser({ userId: USER_A_ID });
    const queuedHook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(harness.wakeTimes).toEqual([0]);
    await advanceTimers(2_000);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    const accepted = { kind: "accepted", status: 204, data: null } as const;
    await settleDeferred(deferredWake, accepted);
    await advanceTimers(58_000);
    expect(harness.wakeTimes).toEqual([0, 30_000, 60_000]);
    expect(queuedHook.result.current.isActive).toBe(true);
    queuedHook.unmount();

    harness.wakeTimes.length = 0;
    vi.setSystemTime(200_000);
    let row = makeJobRow({ id: JOB_2_ID, status: "queued" });
    harness.state.byIdHandler = () => {
      return rowsReply(row);
    };
    const transHook = mountJob(JOB_2_ID);
    await advanceTimers(0);
    expect(harness.wakeTimes).toEqual([200_000]);
    row = makeRunningRow({ id: JOB_2_ID });
    await advanceTimers(4_000);
    row = makeJobRow({ id: JOB_2_ID, status: "queued" });
    await advanceTimers(24_000);
    expect(harness.wakeTimes).toEqual([200_000]);
    await advanceTimers(2_000);
    expect(harness.wakeTimes).toEqual([200_000, 230_000]);
    transHook.unmount();

    const noHbId = "88888888-8888-4888-8888-888888888888" as BackgroundJob.Id;
    harness.wakeTimes.length = 0;
    vi.setSystemTime(400_000);
    row = makeJobRow({ id: noHbId, status: "running", heartbeat_at: null });
    const noHbHook = mountJob(noHbId);
    await advanceTimers(0);
    expect(harness.wakeTimes).toEqual([400_000]);
    expect(onError).not.toHaveBeenCalled();
    noHbHook.unmount();
  });

  it("stops on terminal and marks stale what the run changed, not another dataset", async () => {
    const endProps = {
      status: "succeeded" as const,
      progress_current: 4,
      progress_total: 4,
      result: { foundCount: 4, notFoundCount: 0 },
    };
    let replyRow = makeRunningRow({ progress_current: 2, progress_total: 4 });
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        return rowsReply(replyRow);
      },
    });
    const tracking = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    const { keys: keysA, invalidated, cancelled } = tracking;
    const keysB = getDatasetOutcomeKeys(DATASET_B_ID);
    const datasetBKeys = [
      keysB.foundKey,
      keysB.settingsKey,
      keysB.columnsKey,
      keysB.datasetKey,
    ];
    datasetBKeys.forEach((key, idx) => {
      queryClient.setQueryData(key, { datasetB: idx });
    });
    const unrelatedKey = ["unrelated", { datasetId: DATASET_A_ID }] as const;
    queryClient.setQueryData(unrelatedKey, { intact: true });
    let foundSignal: AbortSignal | undefined;
    void queryClient
      .fetchQuery({
        queryKey: keysA.foundKey,
        queryFn: ({ signal }) => {
          foundSignal = signal;
          return makeDeferred<unknown>().promise;
        },
      })
      .catch(() => {
        return undefined;
      });
    await harness.activateUser({ userId: USER_A_ID });
    const { result: hook, unmount } = mountJob(JOB_1_ID);
    await advanceTimers(0);
    replyRow = makeJobRow(endProps);
    await advanceTimers(2_000);
    const readsAtEnd = harness.getById.mock.calls.length;
    const { workspaceId } = makeJobModel();
    const expected = [
      keysA.foundKey,
      keysA.settingsKey,
      // Every column list that names the dataset, so not one list's exact key.
      keysA.columnsKey.slice(0, 2),
      keysA.datasetKey,
      [workspaceId, "mapLayerData"],
      ["mapLayerFeatureList", workspaceId],
      ["mapLayerFeatureCount", workspaceId],
      ["mapTimeExtent", workspaceId],
      GeocodingAllowanceClient.QueryKeys.get({ workspaceId }),
    ];
    const done = { job: makeJobModel(endProps), isActive: false };
    expect(hook.current).toEqual(done);
    expect(JobProgressStore.getAllJobs()[0]?.entry.status).toBe("done");
    expect(foundSignal?.aborted).toBe(true);
    expect(cancelled).toContainEqual(keysA.foundKey);
    expect(invalidated).toEqual(expected);
    expect(queryClient.getQueryData(keysA.foundKey)).toEqual(SAVED_LOCATIONS);
    expect(queryClient.getQueryState(keysA.columnsKey)?.isInvalidated).toBe(
      true,
    );
    datasetBKeys.forEach((key) => {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
    });
    expect(queryClient.getQueryState(unrelatedKey)?.isInvalidated).toBe(false);
    await advanceTimers(60_000);
    expect(harness.getById).toHaveBeenCalledTimes(readsAtEnd);
    unmount();

    await OUTCOME_CASES.reduce(async (chain, rowCase) => {
      await chain;
      const [rawId, first, end, inv] = rowCase;
      const id = rawId as BackgroundJob.Id;
      const dsId = rawId.endsWith("04") ? null : DATASET_A_ID;
      invalidated.length = 0;
      const panelBefore = JobProgressStore.getAllJobs().length;
      let stepRow = makeRunningRow({ id, dataset_id: dsId, status: first });
      harness.state.byIdHandler = () => {
        return rowsReply(stepRow);
      };
      const sub = mountJob(id);
      await advanceTimers(0);
      if (end !== undefined) {
        stepRow = makeJobRow({ id, dataset_id: dsId, status: end });
        await advanceTimers(2_000);
      } else {
        expect(JobProgressStore.getAllJobs()).toHaveLength(panelBefore);
      }
      expect(invalidated).toEqual(inv ? expected : []);
      sub.unmount();
    }, Promise.resolve());
    expect(onError).not.toHaveBeenCalled();
  });

  it("aborts remaining invalidations on mid-invalidation switch", async () => {
    const cancelGate = makeDeferred<void>();
    let replyRow = makeRunningRow({ heartbeat_at: new Date(0).toISOString() });
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        return rowsReply(replyRow);
      },
    });
    const { keys, invalidated } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
      onCancel: async (queryKey) => {
        if (JSON.stringify(queryKey) === JSON.stringify(keys.foundKey)) {
          await cancelGate.promise;
        }
      },
    });
    await harness.activateUser({ userId: USER_A_ID, mainGeneration: 1 });
    const { unmount } = mountJob(JOB_1_ID);
    await advanceTimers(0);
    replyRow = makeJobRow({ status: "succeeded" });
    await advanceTimers(2_000);
    await harness.activateUser({ userId: USER_B_ID, mainGeneration: 2 });
    await settleDeferred(cancelGate, undefined);
    expect(invalidated).toEqual([]);
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });
});
