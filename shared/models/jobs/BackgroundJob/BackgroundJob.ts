/* oxlint-disable typescript/no-namespace */
import type {
  BackgroundJobId,
  BackgroundJobModel,
  BackgroundJobResult,
  BackgroundJobStatus,
  BackgroundJobType,
} from "$/models/jobs/BackgroundJob/BackgroundJob.types.ts";

export { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJobParsers/BackgroundJobParsers.ts";

/** Work the job server runs outside a request, and how far it got. */
export namespace BackgroundJob {
  /** Public type for t. */
  export type T<K extends keyof BackgroundJobModel = "Read"> =
    BackgroundJobModel[K];
  /** Public type for ID. */
  export type Id = BackgroundJobId;
  /** What the job does. */
  export type JobType = BackgroundJobType;
  /** Where the job stands. */
  export type Status = BackgroundJobStatus;
  /** Counts a finished job wrote. */
  export type Result = BackgroundJobResult;
}
