/**
 * Cache-write fencing on same-tick retirement, shell-only revoked-scope
 * cleanup, transient `onCancel` stripping, and UUID casing normalization tests.
 */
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
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  advanceTimers,
  createJobTestContext,
  JOB_1_ID,
  JOB_2_ID,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

const HEX_JOB_LOWER_ID =
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;
const HEX_JOB_UPPER_ID =
  "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA" as BackgroundJob.Id;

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

  it("strips onCancel on transient fail and normalizes ID case", async () => {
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
    const { queryClient, onError, harness, wrapper, mountJob } =
      createJobTestContext({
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
    hook.unmount();

    let caseStep = 1;
    harness.state.byIdHandler = () => {
      return rowsReply(
        makeRunningRow({ id: HEX_JOB_LOWER_ID, progress_current: caseStep }),
      );
    };
    const upperHook = renderHook(
      () => {
        return useBackgroundJobRead(scope, HEX_JOB_UPPER_ID, "upper-owner");
      },
      { wrapper },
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
    expect(onError).not.toHaveBeenCalled();
    upperHook.unmount();
    lowerHook.unmount();
  });
});
