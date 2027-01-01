import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

function _assertNoError(
  error: Readonly<{ message: string }> | null,
  action: string,
): void {
  if (error) {
    throw new Error(`[e2e] ${action} failed: ${error.message}`);
  }
}

/**
 * Throws unless the stack has the batch geocoding tables and no job is queued
 * or running. A job server started by this run would claim such a job.
 */
export async function assertIdleGeocodingStack(
  admin: AvaSupabaseDBClient,
): Promise<void> {
  const ledger = await admin
    .from("geocoding_submissions")
    .select("submission_id")
    .limit(1);
  _assertNoError(ledger.error, "reading the batch geocoding ledger");
  const jobs = await admin
    .from("background_jobs")
    .select("id", { count: "exact", head: true })
    .in("status", ["queued", "running"]);
  _assertNoError(jobs.error, "counting unfinished jobs");
  if (jobs.count !== 0) {
    throw new Error("[e2e] The job queue holds unfinished jobs");
  }
}

/** The status of every run queued for one dataset. */
export async function readRunStatuses(
  options: Readonly<{ admin: AvaSupabaseDBClient; datasetId: string }>,
): Promise<string[]> {
  const { data, error } = await options.admin
    .from("background_jobs")
    .select("status")
    .eq("dataset_id", options.datasetId);
  _assertNoError(error, "reading the dataset's runs");
  return (data ?? []).map((job) => {
    return job.status;
  });
}

/**
 * Removes one test dataset's runs and ledger rows, and its workspace's lookup
 * usage. Ledger rows outlive their job and dataset and count against the
 * shared daily ceiling. Call it after the job server stopped, and only for a
 * workspace this run created.
 */
export async function retireGeocodingWork(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    datasetId: string;
  }>,
): Promise<void> {
  const { admin, datasetId, workspaceId } = options;
  const submissions = await admin
    .from("geocoding_submissions")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("dataset_id", datasetId);
  _assertNoError(submissions.error, "deleting the test's ledger rows");
  const jobs = await admin
    .from("background_jobs")
    .delete()
    .eq("dataset_id", datasetId);
  _assertNoError(jobs.error, "deleting the test's runs");
  const usage = await admin
    .from("workspaces__geocoding_usage")
    .delete()
    .eq("workspace_id", workspaceId);
  _assertNoError(usage.error, "deleting the test workspace's usage");
}
