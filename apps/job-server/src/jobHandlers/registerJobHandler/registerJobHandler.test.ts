import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { describe, expect, it, vi } from "vitest";
import type { JobRunContext } from "@job-server/jobHandlers/JobHandler.types";

function _createRunContext(): JobRunContext {
  return {
    job: createTestClaimedJob().job,
    reportProgress: vi.fn(async () => {
      return true;
    }),
    saveState: vi.fn(async () => {
      return undefined;
    }),
    shutdownSignal: new AbortController().signal,
  };
}

describe("registerJobHandler", () => {
  it("keeps the handler's job type", () => {
    const registeredHandler = registerJobHandler(createNoopJobHandler());

    expect(registeredHandler.jobType).toBe("geocode_dataset");
  });

  it("runs the handler with the parsed payload and state", async () => {
    const run = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const registeredHandler = registerJobHandler(createNoopJobHandler(run));

    const preparedRun = registeredHandler.prepare({
      payload: { stepCount: 4 },
      state: {},
    });
    await preparedRun(_createRunContext());

    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { stepCount: 4 },
        state: { completedSteps: 0 },
      }),
    );
  });

  it("throws while preparing when the stored payload is invalid", () => {
    const registeredHandler = registerJobHandler(createNoopJobHandler());

    expect(() => {
      return registeredHandler.prepare({
        payload: { steps: "two" },
        state: {},
      });
    }).toThrow();
  });
});
