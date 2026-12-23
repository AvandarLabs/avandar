create type "public"."background_jobs__status" as enum ('queued', 'running', 'succeeded', 'failed', 'cancelled');

create type "public"."background_jobs__type" as enum ('geocode_dataset');

  create table "public"."background_jobs" (
    "id" uuid not null default gen_random_uuid(),
    "workspace_id" uuid not null,
    "created_by" uuid not null,
    "job_type" public.background_jobs__type not null,
    "dataset_id" uuid,
    "status" public.background_jobs__status not null default 'queued'::public.background_jobs__status,
    "progress_current" integer not null default 0,
    "progress_total" integer not null default 0,
    "result" jsonb,
    "error_code" text,
    "attempt_count" integer not null default 0,
    "heartbeat_at" timestamp with time zone,
    "started_at" timestamp with time zone,
    "finished_at" timestamp with time zone,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."background_jobs" enable row level security;


  create table "public"."background_jobs__claims" (
    "job_id" uuid not null,
    "claim_id" uuid not null,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."background_jobs__claims" enable row level security;


  create table "public"."background_jobs__payloads" (
    "job_id" uuid not null,
    "payload" jsonb not null,
    "state" jsonb not null default '{}'::jsonb,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."background_jobs__payloads" enable row level security;

CREATE UNIQUE INDEX background_jobs__claims_pkey ON public.background_jobs__claims USING btree (job_id);

CREATE INDEX background_jobs__created_by_idx ON public.background_jobs USING btree (created_by);

CREATE INDEX background_jobs__dataset_id_idx ON public.background_jobs USING btree (dataset_id);

CREATE UNIQUE INDEX background_jobs__payloads_pkey ON public.background_jobs__payloads USING btree (job_id);

CREATE INDEX background_jobs__unfinished_idx ON public.background_jobs USING btree (created_at, id) WHERE (status = ANY (ARRAY['queued'::public.background_jobs__status, 'running'::public.background_jobs__status]));

CREATE INDEX background_jobs__workspace_id_idx ON public.background_jobs USING btree (workspace_id);

CREATE UNIQUE INDEX background_jobs_pkey ON public.background_jobs USING btree (id);

alter table "public"."background_jobs" add constraint "background_jobs_pkey" PRIMARY KEY using index "background_jobs_pkey";

alter table "public"."background_jobs__claims" add constraint "background_jobs__claims_pkey" PRIMARY KEY using index "background_jobs__claims_pkey";

alter table "public"."background_jobs__payloads" add constraint "background_jobs__payloads_pkey" PRIMARY KEY using index "background_jobs__payloads_pkey";

alter table "public"."background_jobs" add constraint "background_jobs__attempt_count_is_non_negative" CHECK ((attempt_count >= 0)) not valid;

alter table "public"."background_jobs" validate constraint "background_jobs__attempt_count_is_non_negative";

alter table "public"."background_jobs" add constraint "background_jobs__error_code_only_when_failed" CHECK (((error_code IS NULL) OR (status = 'failed'::public.background_jobs__status))) not valid;

alter table "public"."background_jobs" validate constraint "background_jobs__error_code_only_when_failed";

alter table "public"."background_jobs" add constraint "background_jobs__finished_at_matches_status" CHECK (((status = ANY (ARRAY['succeeded'::public.background_jobs__status, 'failed'::public.background_jobs__status, 'cancelled'::public.background_jobs__status])) = (finished_at IS NOT NULL))) not valid;

alter table "public"."background_jobs" validate constraint "background_jobs__finished_at_matches_status";

alter table "public"."background_jobs" add constraint "background_jobs__progress_is_non_negative" CHECK (((progress_current >= 0) AND (progress_total >= 0))) not valid;

alter table "public"."background_jobs" validate constraint "background_jobs__progress_is_non_negative";

alter table "public"."background_jobs" add constraint "background_jobs__result_is_object" CHECK (((result IS NULL) OR (jsonb_typeof(result) = 'object'::text))) not valid;

alter table "public"."background_jobs" validate constraint "background_jobs__result_is_object";

alter table "public"."background_jobs" add constraint "background_jobs_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs" validate constraint "background_jobs_created_by_fkey";

alter table "public"."background_jobs" add constraint "background_jobs_dataset_id_workspace_id_fkey" FOREIGN KEY (dataset_id, workspace_id) REFERENCES public.datasets(id, workspace_id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs" validate constraint "background_jobs_dataset_id_workspace_id_fkey";

alter table "public"."background_jobs" add constraint "background_jobs_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs" validate constraint "background_jobs_workspace_id_fkey";

alter table "public"."background_jobs__claims" add constraint "background_jobs__claims_job_id_fkey" FOREIGN KEY (job_id) REFERENCES public.background_jobs(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs__claims" validate constraint "background_jobs__claims_job_id_fkey";

alter table "public"."background_jobs__payloads" add constraint "background_jobs__payloads_job_id_fkey" FOREIGN KEY (job_id) REFERENCES public.background_jobs(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs__payloads" validate constraint "background_jobs__payloads_job_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.background_jobs__claim_next()
 RETURNS TABLE(job public.background_jobs, payload jsonb, state jsonb, claim_id uuid)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_now timestamptz := clock_timestamp();
  v_abandoned_ids uuid[];
  v_job_id uuid;
  v_claim_id uuid;
  v_claimed_job public.background_jobs;
  v_payload jsonb;
  v_state jsonb;
begin
  with
    stalled_candidates as (
      select j.id
      from public.background_jobs j
      where
        j.status = 'running' and
        j.heartbeat_at < v_now - interval '2 minutes' and
        j.attempt_count >= 3
      order by j.created_at, j.id
      for update skip locked
    ),
    abandoned_jobs as (
      update public.background_jobs j
      set
        status = 'failed',
        error_code = 'gave_up',
        finished_at = v_now
      from stalled_candidates sc
      where j.id = sc.id
      returning j.id
    )
  select array_agg(a.id)
  into v_abandoned_ids
  from abandoned_jobs a;

  if v_abandoned_ids is not null then
    delete from public.background_jobs__claims c
    where c.job_id = any(v_abandoned_ids);

    delete from public.background_jobs__payloads p
    where p.job_id = any(v_abandoned_ids);
  end if;

  select j.id
  into v_job_id
  from public.background_jobs j
  where
    j.status = 'queued' or
    (
      j.status = 'running' and
      j.heartbeat_at < v_now - interval '2 minutes' and
      j.attempt_count < 3
    )
  order by j.created_at, j.id
  limit 1
  for update skip locked;

  if v_job_id is null then
    return;
  end if;

  update public.background_jobs j
  set
    status = 'running',
    started_at = v_now,
    heartbeat_at = v_now,
    attempt_count = j.attempt_count + 1
  where j.id = v_job_id
  returning j.* into v_claimed_job;

  v_claim_id := gen_random_uuid();

  insert into public.background_jobs__claims (job_id, claim_id)
  values (v_job_id, v_claim_id)
  on conflict (job_id) do update
    set claim_id = excluded.claim_id;

  select p.payload, p.state
  into v_payload, v_state
  from public.background_jobs__payloads p
  where p.job_id = v_job_id;

  job := v_claimed_job;
  payload := v_payload;
  state := coalesce(v_state, '{}'::jsonb);
  claim_id := v_claim_id;
  return next;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__finish(p_job_id uuid, p_claim_id uuid, p_status public.background_jobs__status, p_result jsonb DEFAULT NULL::jsonb, p_error_code text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_status is null or p_status not in ('succeeded', 'failed', 'cancelled') then
    raise exception 'A job can only finish as succeeded, failed, or cancelled' using errcode = '22023';
  end if;

  if p_claim_id is null then
    return;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return;
  end if;

  delete from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return;
  end if;

  update public.background_jobs j
  set
    status = p_status,
    result = p_result,
    error_code = p_error_code,
    finished_at = clock_timestamp()
  where j.id = p_job_id;

  delete from public.background_jobs__payloads p
  where p.job_id = p_job_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__heartbeat(p_job_id uuid, p_claim_id uuid, p_progress_current integer, p_progress_total integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_claim_id is null then
    return false;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return false;
  end if;

  perform 1
  from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return false;
  end if;

  update public.background_jobs j
  set
    heartbeat_at = clock_timestamp(),
    progress_current = p_progress_current,
    progress_total = p_progress_total
  where j.id = p_job_id;

  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__release(p_job_id uuid, p_claim_id uuid, p_state jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_claim_id is null then
    return;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return;
  end if;

  delete from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return;
  end if;

  update public.background_jobs j
  set
    status = 'queued',
    attempt_count = greatest(j.attempt_count - 1, 0),
    heartbeat_at = null
  where j.id = p_job_id;

  update public.background_jobs__payloads p
  set state = p_state
  where p.job_id = p_job_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__save_state(p_job_id uuid, p_claim_id uuid, p_state jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_claim_id is null then
    return;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return;
  end if;

  perform 1
  from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return;
  end if;

  update public.background_jobs__payloads p
  set state = p_state
  where p.job_id = p_job_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_background_jobs__cancel(p_job_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid;
  v_created_by uuid;
  v_workspace_id uuid;
  v_dataset_id uuid;
  v_is_allowed boolean;
begin
  v_user_id := auth.uid ();

  -- Read without a lock: the caller has not been authorized yet.
  select j.created_by, j.workspace_id, j.dataset_id
  into v_created_by, v_workspace_id, v_dataset_id
  from public.background_jobs j
  where j.id = p_job_id;

  -- Short-circuit non-members and missing jobs before dataset permission
  -- helpers run, so zero-workspace callers get the same refusal.
  if
    v_created_by is null or
    v_user_id is null or
    not public.util__is_workspace_member (v_workspace_id, v_user_id)
  then
    raise exception 'Only the person who started a job or an editor of its dataset can cancel it'
      using errcode = '42501', hint = 'cancel_not_allowed';
  end if;

  v_is_allowed :=
    v_created_by = v_user_id or
    (
      v_dataset_id is not null and
      public.util__auth_user_may_select_dataset (v_dataset_id) and
      public.util__auth_user_can_access_resource (
        'dataset'::public.resource_type,
        v_dataset_id,
        'editor'::public.role_level
      )
    );

  if not coalesce(v_is_allowed, false) then
    raise exception 'Only the person who started a job or an editor of its dataset can cancel it'
      using errcode = '42501', hint = 'cancel_not_allowed';
  end if;

  update public.background_jobs j
  set
    status = 'cancelled',
    finished_at = clock_timestamp()
  where
    j.id = p_job_id and
    j.status in ('queued', 'running');

  if found then
    delete from public.background_jobs__claims c
    where c.job_id = p_job_id;

    delete from public.background_jobs__payloads p
    where p.job_id = p_job_id;
  end if;
end;
$function$
;

grant select on table "public"."background_jobs" to "authenticated";

grant delete on table "public"."background_jobs" to "service_role";

grant insert on table "public"."background_jobs" to "service_role";

grant select on table "public"."background_jobs" to "service_role";

grant update on table "public"."background_jobs" to "service_role";

grant delete on table "public"."background_jobs__claims" to "service_role";

grant insert on table "public"."background_jobs__claims" to "service_role";

grant select on table "public"."background_jobs__claims" to "service_role";

grant update on table "public"."background_jobs__claims" to "service_role";

grant delete on table "public"."background_jobs__payloads" to "service_role";

grant insert on table "public"."background_jobs__payloads" to "service_role";

grant select on table "public"."background_jobs__payloads" to "service_role";

grant update on table "public"."background_jobs__payloads" to "service_role";


  create policy "Creators and dataset readers can select background jobs"
  on "public"."background_jobs"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN public.util__is_workspace_member(workspace_id, ( SELECT auth.uid() AS uid)) THEN ((created_by = ( SELECT auth.uid() AS uid)) OR ((dataset_id IS NOT NULL) AND public.util__auth_user_may_select_dataset(dataset_id)))
    ELSE false
END);


CREATE TRIGGER tr__background_jobs__set_updated_at BEFORE UPDATE ON public.background_jobs FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__background_jobs__claims__set_updated_at BEFORE UPDATE ON public.background_jobs__claims FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__background_jobs__payloads__set_updated_at BEFORE UPDATE ON public.background_jobs__payloads FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.background_jobs__claim_next() from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__claim_next() to "service_role";
revoke all privileges on function public.background_jobs__finish(p_job_id uuid, p_claim_id uuid, p_status background_jobs__status, p_result jsonb, p_error_code text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__finish(p_job_id uuid, p_claim_id uuid, p_status background_jobs__status, p_result jsonb, p_error_code text) to "service_role";
revoke all privileges on function public.background_jobs__heartbeat(p_job_id uuid, p_claim_id uuid, p_progress_current integer, p_progress_total integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__heartbeat(p_job_id uuid, p_claim_id uuid, p_progress_current integer, p_progress_total integer) to "service_role";
revoke all privileges on function public.background_jobs__release(p_job_id uuid, p_claim_id uuid, p_state jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__release(p_job_id uuid, p_claim_id uuid, p_state jsonb) to "service_role";
revoke all privileges on function public.background_jobs__save_state(p_job_id uuid, p_claim_id uuid, p_state jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__save_state(p_job_id uuid, p_claim_id uuid, p_state jsonb) to "service_role";
revoke all privileges on function public.rpc_background_jobs__cancel(p_job_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_background_jobs__cancel(p_job_id uuid) to "authenticated";
