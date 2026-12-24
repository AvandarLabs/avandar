/**
 * Where a background job stands.
 *
 * Enum values:
 *
 * `queued` - Waiting for the job server to claim it.
 *
 * `running` - Claimed. The job server writes a heartbeat while it runs, so
 *  a running job with an old heartbeat belongs to a server that stopped.
 *
 * `succeeded` - Finished, with counts in `result`.
 *
 * `failed` - Stopped for good, with the reason in `error_code`.
 *
 * `cancelled` - Stopped by its creator or an editor of its dataset.
 */
create type public.background_jobs__status as enum(
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled'
);
