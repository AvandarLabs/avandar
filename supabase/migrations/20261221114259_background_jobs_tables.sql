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


  create table "public"."background_jobs__payloads" (
    "job_id" uuid not null,
    "payload" jsonb not null,
    "state" jsonb not null default '{}'::jsonb,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."background_jobs__payloads" enable row level security;

CREATE INDEX background_jobs__created_by_idx ON public.background_jobs USING btree (created_by);

CREATE INDEX background_jobs__dataset_id_idx ON public.background_jobs USING btree (dataset_id);

CREATE UNIQUE INDEX background_jobs__payloads_pkey ON public.background_jobs__payloads USING btree (job_id);

CREATE INDEX background_jobs__unfinished_idx ON public.background_jobs USING btree (created_at, id) WHERE (status = ANY (ARRAY['queued'::public.background_jobs__status, 'running'::public.background_jobs__status]));

CREATE INDEX background_jobs__workspace_id_idx ON public.background_jobs USING btree (workspace_id);

CREATE UNIQUE INDEX background_jobs_pkey ON public.background_jobs USING btree (id);

alter table "public"."background_jobs" add constraint "background_jobs_pkey" PRIMARY KEY using index "background_jobs_pkey";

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

alter table "public"."background_jobs__payloads" add constraint "background_jobs__payloads_job_id_fkey" FOREIGN KEY (job_id) REFERENCES public.background_jobs(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."background_jobs__payloads" validate constraint "background_jobs__payloads_job_id_fkey";

grant select on table "public"."background_jobs" to "authenticated";

grant delete on table "public"."background_jobs" to "service_role";

grant insert on table "public"."background_jobs" to "service_role";

grant select on table "public"."background_jobs" to "service_role";

grant update on table "public"."background_jobs" to "service_role";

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

CREATE TRIGGER tr__background_jobs__payloads__set_updated_at BEFORE UPDATE ON public.background_jobs__payloads FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();


