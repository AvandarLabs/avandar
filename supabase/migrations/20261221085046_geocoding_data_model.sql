create type "public"."datasets__geocoded_addresses__precision" as enum ('address', 'street', 'district', 'region');

create type "public"."datasets__geocoded_addresses__source" as enum ('provider', 'manual');

create type "public"."datasets__geocoded_addresses__status" as enum ('found', 'not_found');

  create table "public"."workspaces__geocoding_usage" (
    "workspace_id" uuid not null,
    "usage_date" date not null,
    "lookup_count" integer not null default 0,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."workspaces__geocoding_usage" enable row level security;

CREATE UNIQUE INDEX workspaces__geocoding_usage__pkey ON public.workspaces__geocoding_usage USING btree (workspace_id, usage_date);

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage__pkey" PRIMARY KEY using index "workspaces__geocoding_usage__pkey";

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage__lookup_count_not_negative" CHECK ((lookup_count >= 0)) not valid;

alter table "public"."workspaces__geocoding_usage" validate constraint "workspaces__geocoding_usage__lookup_count_not_negative";

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."workspaces__geocoding_usage" validate constraint "workspaces__geocoding_usage_workspace_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid)
 RETURNS TABLE(monthly_allowance integer, used_this_month integer, remaining integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_allowance integer;
  v_used integer;
begin
  if not public.util__is_workspace_member (p_workspace_id, auth.uid ()) then
    raise exception 'Only a member of this workspace can read its lookup allowance'
      using errcode = '42501', hint = 'workspace_member_required';
  end if;

  v_allowance := public.util__geocoding_monthly_allowance (p_workspace_id);
  v_used := public.workspaces__geocoding_usage__used_this_month (p_workspace_id);

  return query select v_allowance, v_used, greatest(v_allowance - v_used, 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__geocoding_monthly_allowance(p_workspace_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_free_allowance constant integer := 500;
  v_basic_allowance constant integer := 5000;
  v_premium_allowance constant integer := 25000;
  v_status public.subscriptions__status;
  v_plan public.subscriptions__feature_plan_type;
begin
  select s.subscription_status, s.feature_plan_type
  into v_status, v_plan
  from public.subscriptions s
  where s.workspace_id = p_workspace_id
  limit 1;

  if v_status is null or
    v_status not in ('active'::public.subscriptions__status,
                     'trialing'::public.subscriptions__status) then
    return v_free_allowance;
  end if;

  return case v_plan
    when 'premium'::public.subscriptions__feature_plan_type then v_premium_allowance
    when 'basic'::public.subscriptions__feature_plan_type then v_basic_allowance
    else v_free_allowance
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(sum(daily_usage.lookup_count), 0)::integer
  from public.workspaces__geocoding_usage daily_usage
  where
    daily_usage.workspace_id = p_workspace_id and
    daily_usage.usage_date >= date_trunc('month', now() at time zone 'utc')::date and
    daily_usage.usage_date < (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date;
$function$
;

grant select on table "public"."workspaces__geocoding_usage" to "authenticated";

grant delete on table "public"."workspaces__geocoding_usage" to "service_role";

grant insert on table "public"."workspaces__geocoding_usage" to "service_role";

grant select on table "public"."workspaces__geocoding_usage" to "service_role";

grant update on table "public"."workspaces__geocoding_usage" to "service_role";


  create policy "Workspace members can select their workspace's lookup usage"
  on "public"."workspaces__geocoding_usage"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));


CREATE TRIGGER tr__workspaces__geocoding_usage__set_updated_at BEFORE UPDATE ON public.workspaces__geocoding_usage FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) to "authenticated";
revoke all privileges on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) to "service_role";
revoke all privileges on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) to "service_role";
