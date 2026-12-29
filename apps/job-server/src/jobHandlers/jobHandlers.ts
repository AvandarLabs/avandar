import { createGeocodeDatasetJobHandler } from "@job-server/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/createGeocodeDatasetJobHandler";
import type { JobHandlerFactory } from "@job-server/jobHandlers/JobHandler.types";

/**
 * The factory for every job type this server runs. Startup calls each one
 * once. A claimed job whose type has no handler here finishes as failed with
 * `unsupported_job_type`.
 */
export const JOB_HANDLER_FACTORIES: readonly JobHandlerFactory[] = [
  createGeocodeDatasetJobHandler,
];
