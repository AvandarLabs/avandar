/**
 * Work the job server runs outside a request, such as finding locations for
 * a dataset's addresses. Current workspace members read the jobs they
 * started and the jobs on datasets they can read, so a page can show
 * progress. Nobody writes directly: the job server writes through the
 * `background_jobs__*` functions, and users cancel through
 * `rpc_background_jobs__cancel`. A job's input lives in
 * `background_jobs__payloads`, which only the job server reads.
 */
create table public.background_jobs (
  -- Primary key
  id uuid primary key default gen_random_uuid(),
  -- Workspace the job runs in
  workspace_id uuid not null references public.workspaces (id) on update cascade on delete cascade,
  -- The user who started the job. Starting it records their consent.
  created_by uuid not null references auth.users (id) on update cascade on delete cascade,
  -- What the job does
  job_type public.background_jobs__type not null,
  -- The dataset the job works on, if any. The job is deleted with it.
  dataset_id uuid,
  -- Where the job stands
  status public.background_jobs__status not null default 'queued',
  -- Units of work done so far
  progress_current integer not null default 0,
  -- Units of work in the whole job. Zero until the job server counts them.
  progress_total integer not null default 0,
  -- Counts written when the job finishes. Never row data.
  result jsonb,
  -- Why a failed job stopped, as a stable code the app maps to copy
  error_code text,
  -- How many times the job server has claimed the job
  attempt_count integer not null default 0,
  -- Last time the job server reported the job alive
  heartbeat_at timestamptz,
  -- When the job server last claimed the job
  started_at timestamptz,
  -- When the job succeeded, failed, or was cancelled
  finished_at timestamptz,
  -- Timestamp of when the job was created
  created_at timestamptz not null default now(),
  -- Timestamp of when the job was last updated
  updated_at timestamptz not null default now(),
  -- Keeps the job in its dataset's workspace. Not checked when dataset_id
  -- is null.
  foreign key (dataset_id, workspace_id) references public.datasets (id, workspace_id) on update cascade on delete cascade,
  constraint background_jobs__progress_is_non_negative check (
    progress_current >= 0 and
    progress_total >= 0
  ),
  constraint background_jobs__attempt_count_is_non_negative check (attempt_count >= 0),
  constraint background_jobs__result_is_object check (
    result is null or
    jsonb_typeof(result) = 'object'
  ),
  -- A job has a finish time exactly when it has finished.
  constraint background_jobs__finished_at_matches_status check (
    (
      status in ('succeeded', 'failed', 'cancelled')
    ) = (finished_at is not null)
  ),
  -- Only a failed job carries an error code.
  constraint background_jobs__error_code_only_when_failed check (
    error_code is null or
    status = 'failed'
  )
);

-- Finds the next job to claim, oldest first.
create index background_jobs__unfinished_idx on public.background_jobs (created_at, id)
where
  status in ('queued', 'running');

create index background_jobs__created_by_idx on public.background_jobs (created_by);

create index background_jobs__dataset_id_idx on public.background_jobs (dataset_id);

create index background_jobs__workspace_id_idx on public.background_jobs (workspace_id);

create trigger tr__background_jobs__set_updated_at before
update on public.background_jobs for each row
execute function public.util__set_updated_at ();

alter table public.background_jobs enable row level security;

-- Signed-in users read only. The job server writes through the
-- service-role functions, and users cancel through the cancel RPC.
grant
select
  on table public.background_jobs to authenticated;

grant
select
,
  insert,
update,
delete on table public.background_jobs to service_role;

-- Members can see jobs they started even after losing dataset access.
-- Other members need permission to read the dataset. The outer membership
-- gate also ensures non-members short-circuit before dataset permission
-- checks run.
create policy "Creators and dataset readers can select background jobs" on public.background_jobs for
select
  to authenticated using (
    case
      when public.util__is_workspace_member (
        public.background_jobs.workspace_id,
        (
          select
            auth.uid ()
        )
      ) then (
        public.background_jobs.created_by = (
          select
            auth.uid ()
        ) or
        (
          public.background_jobs.dataset_id is not null and
          public.util__auth_user_may_select_dataset (public.background_jobs.dataset_id)
        )
      )
      else false
    end
  );
