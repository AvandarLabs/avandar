import { z } from "zod";
import type {
  JobHandler,
  JobHandlerContext,
  JobHandlerOutcome,
} from "@job-server/jobHandlers/JobHandler.types";

const NoopPayloadSchema = z.object({
  stepCount: z.number().int().nonnegative(),
});
const NoopStateSchema = z.object({
  completedSteps: z.number().int().nonnegative().default(0),
});

/** Input of the test handler. */
export type NoopPayload = z.infer<typeof NoopPayloadSchema>;
/** Saved progress of the test handler. */
export type NoopState = z.infer<typeof NoopStateSchema>;

/** Reports every step done, saves that, and succeeds. */
async function _runAllSteps(
  context: JobHandlerContext<NoopPayload, NoopState>,
): Promise<JobHandlerOutcome> {
  const { stepCount } = context.payload;
  const isStillRunning = await context.reportProgress({
    current: stepCount,
    total: stepCount,
  });
  if (!isStillRunning) {
    return { status: "cancelled" };
  }
  await context.saveState({ completedSteps: stepCount });
  return { status: "succeeded", result: { completedSteps: stepCount } };
}

/**
 * A handler for tests only. It uses the `geocode_dataset` type because that
 * is the enum's only value, so it must never be listed in
 * `JOB_HANDLER_FACTORIES`.
 */
export function createNoopJobHandler(
  run: JobHandler<NoopPayload, NoopState>["run"] = _runAllSteps,
): JobHandler<NoopPayload, NoopState> {
  return {
    jobType: "geocode_dataset",
    parsePayload: (raw) => {
      return NoopPayloadSchema.parse(raw);
    },
    parseState: (raw) => {
      return NoopStateSchema.parse(raw);
    },
    run,
  };
}
