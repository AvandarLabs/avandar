import { makeMap, prop } from "@avandar/utils";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { RegisteredJobHandler } from "@job-server/jobHandlers/JobHandler.types";

/** Finds the handler for a job type. */
export type JobHandlerRegistry = {
  get: (jobType: BackgroundJob.JobType) => RegisteredJobHandler | undefined;
};

/**
 * Indexes handlers by job type. Throws when two handlers claim one type, so
 * a duplicate registration stops the server at startup.
 */
export function createJobHandlerRegistry(
  handlers: readonly RegisteredJobHandler[],
): JobHandlerRegistry {
  const duplicateJobType = handlers
    .map(prop("jobType"))
    .find((jobType, index, jobTypes) => {
      return jobTypes.indexOf(jobType) !== index;
    });
  if (duplicateJobType !== undefined) {
    throw new Error(
      `Two job handlers are registered for "${duplicateJobType}".`,
    );
  }
  const handlersByJobType = makeMap(handlers, { key: "jobType" });
  return {
    get: (jobType) => {
      return handlersByJobType.get(jobType);
    },
  };
}
