/**
 * Active claim ownership token for a running background job, kept apart from
 * `background_jobs` so only the job server can read or rotate it. Service
 * role only: RLS is on with no policy, and signed-in users have no grant.
 * Deleted when a job is released, cancelled, given up, finished, or deleted.
 */
create table public.background_jobs__claims (
  -- The running job this claim belongs to
  job_id uuid primary key references public.background_jobs (id) on update cascade on delete cascade,
  -- Unique fencing token rotated on every claim
  claim_id uuid not null,
  -- Timestamp of when the claim row was created
  created_at timestamptz not null default now(),
  -- Timestamp of when the claim row was last updated
  updated_at timestamptz not null default now()
);

create trigger tr__background_jobs__claims__set_updated_at before
update on public.background_jobs__claims for each row
execute function public.util__set_updated_at ();

alter table public.background_jobs__claims enable row level security;

-- Service role only. No policy and no `authenticated` grant.
grant
select
,
  insert,
update,
delete on table public.background_jobs__claims to service_role;
