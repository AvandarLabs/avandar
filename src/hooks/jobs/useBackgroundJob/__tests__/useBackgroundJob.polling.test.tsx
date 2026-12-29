/**
 * Polling cadence, observer election, wake scheduling, transient retry,
 * confirmed absence, terminal display, and scoped invalidation tests.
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

import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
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
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

const OUTCOME_CASES = [
  ["77777777-7777-4777-8777-777777777701", "running", "failed", true],
  ["77777777-7777-4777-8777-777777777702", "running", "cancelled", true],
  ["77777777-7777-4777-8777-777777777703", "succeeded", undefined, false],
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

  it("elects one StrictMode observer and polls at 2000 ms", async () => {
    let progress = 1;
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      strict: true,
      showPanel: true,
      initialById: () => {
        return rowsReply(
          makeRunningRow({ progress_current: progress, progress_total: 10 }),
        );
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const subs = [mountJob(JOB_1_ID), mountJob(JOB_1_ID), mountJob(JOB_1_ID)];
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
    subs[0]!.unmount();
    await advanceTimers(0);
    const subC = mountJob(JOB_1_ID);
    await advanceTimers(2_000);
    expect(JobProgressStore.getAllJobs()).toHaveLength(1);
    expect(JobProgressStore.getAllJobs()[0]?.id).toBe(panelId);
    expect(subs[1]!.result.current.job?.progressCurrent).toBe(4);
    expect(subC.result.current.job?.progressCurrent).toBe(4);
    expect(onError).not.toHaveBeenCalled();
    [subs[1]!, subs[2]!, subC].forEach((hook) => {
      hook.unmount();
    });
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

  it("wakes queued or heartbeat-less runs and keeps cooldown", async () => {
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
    const reply = { kind: "accepted" as const, status: 204, data: null };
    await settleDeferred(deferredWake, reply);
    await advanceTimers(58_000);
    expect(harness.wakeTimes).toEqual([0, 30_000, 60_000]);
    expect(queuedHook.result.current.isActive).toBe(true);
    queuedHook.unmount();
    harness.wakeTimes.length = 0;
    vi.setSystemTime(200_000);
    let row = makeJobRow({
      id: JOB_2_ID,
      status: "running",
      heartbeat_at: null,
    });
    harness.state.byIdHandler = () => {
      return rowsReply(row);
    };
    const noHb = mountJob(JOB_2_ID);
    await advanceTimers(0);
    expect(harness.wakeTimes).toEqual([200_000]);
    row = makeRunningRow({ id: JOB_2_ID });
    await advanceTimers(4_000);
    row = makeJobRow({ id: JOB_2_ID, status: "queued" });
    await advanceTimers(24_000);
    expect(harness.wakeTimes).toEqual([200_000]);
    await advanceTimers(2_000);
    expect(harness.wakeTimes).toEqual([200_000, 230_000]);
    expect(onError).not.toHaveBeenCalled();
    noHb.unmount();
  });

  it("stops on terminal and invalidates exact dataset keys", async () => {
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
    const unrelatedKey = ["unrelated", { datasetId: DATASET_A_ID }] as const;
    queryClient.setQueryData(keysB.foundKey, [{ id: "loc-b" }]);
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
    const expected = [
      keysA.foundKey,
      keysA.settingsKey,
      keysA.columnsKey,
      keysA.datasetKey,
    ];
    const done = { job: makeJobModel(endProps), isActive: false };
    expect(hook.current).toEqual(done);
    expect(JobProgressStore.getAllJobs()[0]?.entry.status).toBe("done");
    expect(foundSignal?.aborted).toBe(true);
    expect(cancelled).toContainEqual(keysA.foundKey);
    expect(invalidated).toEqual(expected);
    expect(queryClient.getQueryData(keysA.foundKey)).toEqual(SAVED_LOCATIONS);
    const stateB = queryClient.getQueryState(keysB.foundKey);
    expect(stateB?.isInvalidated).toBe(false);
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

  it("retries transient reads, prevents overlap, and caches null", async () => {
    const runningRow = makeRunningRow({
      progress_current: 3,
      progress_total: 6,
    });
    const running = makeJobModel(runningRow);
    const deferredPoll = makeDeferred<JobReply>();
    let phase: "http500" | "running" | "malformed" | "deferred" | "empty" =
      "http500";
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        if (phase === "http500") {
          return { kind: "failure", reason: "http", status: 500, data: null };
        }
        if (phase === "malformed") {
          return rowsReply(makeJobRow({ progress_current: -1 }));
        }
        if (phase === "deferred") {
          return deferredPoll.promise;
        }
        return phase === "empty"
          ? { kind: "rows", rows: [] }
          : rowsReply(runningRow);
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const { result: hook, unmount } = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(hook.current).toEqual({ job: undefined, isActive: false });
    phase = "running";
    await advanceTimers(2_000);
    expect(hook.current).toEqual({ job: running, isActive: true });
    phase = "malformed";
    await advanceTimers(2_000);
    expect(hook.current).toEqual({ job: running, isActive: true });
    const feedback = () => {
      return JobProgressStore.getAllJobs()[0]?.entry.background?.feedback;
    };
    expect(feedback()).toBe("refresh");
    expect(harness.wakeTimes).toEqual([]);
    phase = "deferred";
    await advanceTimers(2_000);
    const pendingReads = harness.getById.mock.calls.length;
    await advanceTimers(4_000);
    expect(harness.getById).toHaveBeenCalledTimes(pendingReads);
    await settleDeferred(deferredPoll, rowsReply(runningRow));
    expect(feedback()).toBeUndefined();
    phase = "empty";
    await advanceTimers(2_000);
    const readsAtAbsence = harness.getById.mock.calls.length;
    expect(hook.current).toEqual({ job: undefined, isActive: false });
    const key = BackgroundJobKeys.byId(scope, JOB_1_ID);
    const absent = { kind: "confirmed", row: null };
    expect(queryClient.getQueryData(key)).toMatchObject(absent);
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    await advanceTimers(60_000);
    expect(harness.getById).toHaveBeenCalledTimes(readsAtAbsence);
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });
});
