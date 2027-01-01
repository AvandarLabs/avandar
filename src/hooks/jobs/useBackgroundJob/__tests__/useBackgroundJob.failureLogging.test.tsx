/**
 * Failure logging tests for `useBackgroundJob`: cancel and progress read
 * failures that show panel feedback call `Logger.error` with only sanitized
 * diagnostics, never raw server text.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase call");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { logSafeBackgroundJobFailure } from "@/hooks/jobs/useBackgroundJob/logSafeBackgroundJobFailure";
import { Logger } from "@/utils/Logger";
import {
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
  DATASET_VIEWER_ID,
  panelText,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  JOB_1_ID,
  resetAllJobTestSingletons,
} from "./useBackgroundJob.fixtures";

const SENTINEL = "SENTINEL-Bearer-secret-token-and-customer-address";

function _spyOnLoggerError(): ReturnType<typeof vi.spyOn> {
  return vi.spyOn(Logger, "error").mockImplementation(() => {
    // Silences console output while recording calls.
  });
}

function _serializeCalls(spy: ReturnType<typeof vi.spyOn>): string {
  return spy.mock.calls
    .flat()
    .map((arg: unknown) => {
      return arg instanceof Error
        ? `${arg.name}: ${arg.message}`
        : JSON.stringify(arg);
    })
    .join("\n");
}

describe("useBackgroundJob failure logging", () => {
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

  it("logs a sanitized client error without server text when a cancel request fails", async () => {
    const loggerError = _spyOnLoggerError();
    const { state, activateUser, mountJob } = createCancelTestContext();
    state.onCancel = () => {
      throw new Error(`POST /jobs/cancel failed: ${SENTINEL}`);
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    clickCancelTwice();
    await advanceTimers(0);

    expect(loggerError).toHaveBeenCalledWith(
      expect.any(BackgroundJobClientError),
      { devMsg: "Cancelling a background job failed" },
    );
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);
    hook.unmount();
  });

  it("logs a sanitized client error when the server refuses a cancel", async () => {
    const loggerError = _spyOnLoggerError();
    const { activateUser, mountJob } = createCancelTestContext();

    await activateUser({ userId: DATASET_VIEWER_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    clickCancelTwice();
    await advanceTimers(0);

    expect(loggerError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "cancel_not_allowed" }),
      { devMsg: "Cancelling a background job failed" },
    );
    hook.unmount();
  });

  it("logs a sanitized client error without server text when a progress read fails", async () => {
    const loggerError = _spyOnLoggerError();
    let reads = 0;
    const { state, activateUser, mountJob } = createCancelTestContext();
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 2) {
        throw new Error(`GET /jobs/by-id failed: ${SENTINEL}`);
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(loggerError).not.toHaveBeenCalled();
    await advanceTimers(2_000);

    expect(panelText()).toContain("Could not get the latest progress.");
    expect(loggerError).toHaveBeenCalledWith(
      expect.any(BackgroundJobClientError),
      { devMsg: "Reading background job progress failed" },
    );
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);
    hook.unmount();
  });

  it("logs only a fixed diagnostic when the failure is not a sanitized error type", () => {
    const loggerError = _spyOnLoggerError();

    logSafeBackgroundJobFailure({
      caught: new Error(`fetch https://jobs.example/x failed: ${SENTINEL}`),
      devMsg: "Reading background job progress failed",
    });

    expect(loggerError).toHaveBeenCalledWith(
      "Reading background job progress failed",
      { errorType: "unrecognized" },
    );
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);
  });

  it("logs consecutive transient read failures once per outage streak and logs again after recovery", async () => {
    const loggerError = _spyOnLoggerError();
    let reads = 0;
    const { state, activateUser, mountJob } = createCancelTestContext();
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 2 || reads === 3 || reads === 4 || reads === 6) {
        throw new Error(`GET /jobs/by-id failed #${reads}: ${SENTINEL}`);
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(reads).toBe(1);
    expect(loggerError).not.toHaveBeenCalled();

    await advanceTimers(2_000);
    await advanceTimers(2_000);
    await advanceTimers(2_000);
    expect(reads).toBe(4);
    expect(loggerError).toHaveBeenCalledTimes(1);
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);

    await advanceTimers(2_000);
    expect(reads).toBe(5);
    expect(loggerError).toHaveBeenCalledTimes(1);

    await advanceTimers(2_000);
    expect(reads).toBe(6);
    expect(loggerError).toHaveBeenCalledTimes(2);
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);
    hook.unmount();
  });

  it("logs once and suppresses repeats when initial polls fail before any confirmed row", async () => {
    const loggerError = _spyOnLoggerError();
    let reads = 0;
    const { state, activateUser, mountJob } = createCancelTestContext();
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 1 || reads === 2) {
        throw new Error(`GET /jobs/by-id failed #${reads}: ${SENTINEL}`);
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(reads).toBe(1);
    expect(loggerError).toHaveBeenCalledTimes(1);

    await advanceTimers(2_000);
    expect(reads).toBe(2);
    expect(loggerError).toHaveBeenCalledTimes(1);
    expect(_serializeCalls(loggerError)).not.toContain(SENTINEL);
    hook.unmount();
  });
});
