/**
 * A background job's input and saved progress, kept apart from
 * `background_jobs` because the input can hold row data that only the job
 * server may read. Service role only: RLS is on with no policy, and signed-in
 * users have no grant. Deleted when its job finishes, and with its job.
 */
create table public.background_jobs__payloads (
  -- The job this input belongs to
  job_id uuid primary key references public.background_jobs (id) on update cascade on delete cascade,
  -- What the job was asked to do, in the shape its handler parses
  payload jsonb not null,
  -- Progress the handler saved, so a restarted job resumes where it stopped
  state jsonb not null default '{}'::jsonb,
  -- Timestamp of when the payload was created
  created_at timestamptz not null default now(),
  -- Timestamp of when the payload was last updated
  updated_at timestamptz not null default now()
);

create trigger tr__background_jobs__payloads__set_updated_at before
update on public.background_jobs__payloads for each row
execute function public.util__set_updated_at ();

alter table public.background_jobs__payloads enable row level security;

-- Service role only. No policy and no `authenticated` grant.
grant
select
,
  insert,
update,
delete on table public.background_jobs__payloads to service_role;
