import { z } from "zod";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";

const ClaimRowsSchema = z
  .array(
    z.object({ job: z.unknown(), payload: z.unknown(), state: z.unknown() }),
  )
  .max(1);

/**
 * Reads what `background_jobs__claim_next` returns: no rows when there was
 * nothing to claim, or one row with the job, its payload, and its state.
 *
 * Called by `createSupabaseJobStore` when claiming the next job.
 */
export function parseClaimedJobRows(rows: unknown): ClaimedJob | undefined {
  const [claimRow] = ClaimRowsSchema.parse(rows);
  if (!claimRow) {
    return undefined;
  }
  const jobRow = BackgroundJobParsers.DBReadSchema.parse(claimRow.job);
  return {
    job: BackgroundJobParsers.fromDBReadToModelRead(jobRow),
    payload: claimRow.payload,
    state: claimRow.state ?? {},
  };
}
