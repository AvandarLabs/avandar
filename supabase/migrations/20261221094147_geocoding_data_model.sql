create type "public"."datasets__geocoded_addresses__precision" as enum ('address', 'street', 'district', 'region');

create type "public"."datasets__geocoded_addresses__source" as enum ('provider', 'manual');

create type "public"."datasets__geocoded_addresses__status" as enum ('found', 'not_found');

  create table "public"."datasets__geocoded_addresses" (
    "id" uuid not null default gen_random_uuid(),
    "workspace_id" uuid not null,
    "dataset_id" uuid not null,
    "address_key" text not null,
    "address_text" text not null,
    "status" public.datasets__geocoded_addresses__status not null,
    "latitude" double precision,
    "longitude" double precision,
    "precision" public.datasets__geocoded_addresses__precision,
    "matched_level" smallint,
    "matched_label" text,
    "confidence" double precision,
    "source" public.datasets__geocoded_addresses__source not null,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."datasets__geocoded_addresses" enable row level security;


  create table "public"."datasets__geocoding_bindings" (
    "id" uuid not null default gen_random_uuid(),
    "workspace_id" uuid not null,
    "dataset_id" uuid not null,
    "address_column_ids" uuid[] not null,
    "country_code" text not null,
    "language" text not null,
    "latitude_column_id" uuid not null,
    "longitude_column_id" uuid not null,
    "match_column_id" uuid not null,
    "consented_by" uuid not null,
    "consented_at" timestamp with time zone not null,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."datasets__geocoding_bindings" enable row level security;


  create table "public"."workspaces__geocoding_usage" (
    "workspace_id" uuid not null,
    "usage_date" date not null,
    "lookup_count" integer not null default 0,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."workspaces__geocoding_usage" enable row level security;

CREATE UNIQUE INDEX dataset_columns__id_dataset_id_key ON public.dataset_columns USING btree (id, dataset_id);

CREATE UNIQUE INDEX datasets__geocoded_addresses__dataset_id_address_key_key ON public.datasets__geocoded_addresses USING btree (dataset_id, address_key);

CREATE UNIQUE INDEX datasets__geocoded_addresses_pkey ON public.datasets__geocoded_addresses USING btree (id);

CREATE UNIQUE INDEX datasets__geocoding_bindings_dataset_id_key ON public.datasets__geocoding_bindings USING btree (dataset_id);

CREATE UNIQUE INDEX datasets__geocoding_bindings_pkey ON public.datasets__geocoding_bindings USING btree (id);

CREATE INDEX idx_datasets__geocoding_bindings__latitude_column_id ON public.datasets__geocoding_bindings USING btree (latitude_column_id);

CREATE INDEX idx_datasets__geocoding_bindings__longitude_column_id ON public.datasets__geocoding_bindings USING btree (longitude_column_id);

CREATE INDEX idx_datasets__geocoding_bindings__match_column_id ON public.datasets__geocoding_bindings USING btree (match_column_id);

CREATE UNIQUE INDEX workspaces__geocoding_usage__pkey ON public.workspaces__geocoding_usage USING btree (workspace_id, usage_date);

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses_pkey" PRIMARY KEY using index "datasets__geocoded_addresses_pkey";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_pkey" PRIMARY KEY using index "datasets__geocoding_bindings_pkey";

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage__pkey" PRIMARY KEY using index "workspaces__geocoding_usage__pkey";

alter table "public"."dataset_columns" add constraint "dataset_columns__id_dataset_id_key" UNIQUE using index "dataset_columns__id_dataset_id_key";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__address_key_not_blank" CHECK ((address_key <> ''::text)) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__address_key_not_blank";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__address_text_not_blank" CHECK ((address_text <> ''::text)) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__address_text_not_blank";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__confidence_range" CHECK (((confidence IS NULL) OR ((confidence >= (0)::double precision) AND (confidence <= (1)::double precision)))) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__confidence_range";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__dataset_id_address_key_key" UNIQUE using index "datasets__geocoded_addresses__dataset_id_address_key_key";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__found_has_coordinates" CHECK (((status <> 'found'::public.datasets__geocoded_addresses__status) OR ((latitude IS NOT NULL) AND (longitude IS NOT NULL) AND ((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision)) AND ((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision))))) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__found_has_coordinates";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__manual_is_found" CHECK (((source <> 'manual'::public.datasets__geocoded_addresses__source) OR ((status = 'found'::public.datasets__geocoded_addresses__status) AND ("precision" IS NULL) AND (matched_level IS NULL) AND (confidence IS NULL)))) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__manual_is_found";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__matched_level_range" CHECK (((matched_level IS NULL) OR ((matched_level >= 0) AND (matched_level <= 2)))) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__matched_level_range";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__not_found_is_empty" CHECK (((status <> 'not_found'::public.datasets__geocoded_addresses__status) OR ((latitude IS NULL) AND (longitude IS NULL) AND ("precision" IS NULL) AND (matched_level IS NULL) AND (confidence IS NULL)))) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__not_found_is_empty";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses_dataset_id_workspace_id_fkey" FOREIGN KEY (dataset_id, workspace_id) REFERENCES public.datasets(id, workspace_id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses_dataset_id_workspace_id_fkey";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__address_column_count" CHECK (((array_ndims(address_column_ids) = 1) AND ((cardinality(address_column_ids) >= 1) AND (cardinality(address_column_ids) <= 6)))) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__address_column_count";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__address_column_ids_not_null" CHECK (
CASE
    WHEN (array_ndims(address_column_ids) = 1) THEN (array_position(address_column_ids, NULL::uuid) IS NULL)
    ELSE false
END) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__address_column_ids_not_null";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__country_code_format" CHECK ((country_code ~ '^[a-z]{2}$'::text)) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__country_code_format";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__distinct_location_columns" CHECK (((latitude_column_id <> longitude_column_id) AND (latitude_column_id <> match_column_id) AND (longitude_column_id <> match_column_id))) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__distinct_location_columns";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__language_format" CHECK ((language ~ '^[a-z]{2}$'::text)) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__language_format";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings__location_columns_not_addresses" CHECK ((NOT ((latitude_column_id = ANY (address_column_ids)) OR (longitude_column_id = ANY (address_column_ids)) OR (match_column_id = ANY (address_column_ids))))) not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings__location_columns_not_addresses";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_dataset_id_key" UNIQUE using index "datasets__geocoding_bindings_dataset_id_key";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_dataset_id_workspace_id_fkey" FOREIGN KEY (dataset_id, workspace_id) REFERENCES public.datasets(id, workspace_id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings_dataset_id_workspace_id_fkey";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_latitude_column_id_dataset_id_fkey" FOREIGN KEY (latitude_column_id, dataset_id) REFERENCES public.dataset_columns(id, dataset_id) ON DELETE CASCADE not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings_latitude_column_id_dataset_id_fkey";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_longitude_column_id_dataset_i_fkey" FOREIGN KEY (longitude_column_id, dataset_id) REFERENCES public.dataset_columns(id, dataset_id) ON DELETE CASCADE not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings_longitude_column_id_dataset_i_fkey";

alter table "public"."datasets__geocoding_bindings" add constraint "datasets__geocoding_bindings_match_column_id_dataset_id_fkey" FOREIGN KEY (match_column_id, dataset_id) REFERENCES public.dataset_columns(id, dataset_id) ON DELETE CASCADE not valid;

alter table "public"."datasets__geocoding_bindings" validate constraint "datasets__geocoding_bindings_match_column_id_dataset_id_fkey";

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage__lookup_count_not_negative" CHECK ((lookup_count >= 0)) not valid;

alter table "public"."workspaces__geocoding_usage" validate constraint "workspaces__geocoding_usage__lookup_count_not_negative";

alter table "public"."workspaces__geocoding_usage" add constraint "workspaces__geocoding_usage_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."workspaces__geocoding_usage" validate constraint "workspaces__geocoding_usage_workspace_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__delete_location_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.dataset_columns dc
  where
    dc.dataset_id = old.dataset_id and
    dc.id in (old.latitude_column_id, old.longitude_column_id, old.match_column_id);

  return old;
end;
$function$
;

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

grant select on table "public"."datasets__geocoded_addresses" to "authenticated";

grant delete on table "public"."datasets__geocoded_addresses" to "service_role";

grant insert on table "public"."datasets__geocoded_addresses" to "service_role";

grant select on table "public"."datasets__geocoded_addresses" to "service_role";

grant update on table "public"."datasets__geocoded_addresses" to "service_role";

grant select on table "public"."datasets__geocoding_bindings" to "authenticated";

grant delete on table "public"."datasets__geocoding_bindings" to "service_role";

grant insert on table "public"."datasets__geocoding_bindings" to "service_role";

grant select on table "public"."datasets__geocoding_bindings" to "service_role";

grant update on table "public"."datasets__geocoding_bindings" to "service_role";

grant select on table "public"."workspaces__geocoding_usage" to "authenticated";

grant delete on table "public"."workspaces__geocoding_usage" to "service_role";

grant insert on table "public"."workspaces__geocoding_usage" to "service_role";

grant select on table "public"."workspaces__geocoding_usage" to "service_role";

grant update on table "public"."workspaces__geocoding_usage" to "service_role";


  create policy "Dataset viewers can select their found locations"
  on "public"."datasets__geocoded_addresses"
  as permissive
  for select
  to authenticated
using (public.util__auth_user_may_select_dataset(dataset_id));



  create policy "Dataset viewers can select their location settings"
  on "public"."datasets__geocoding_bindings"
  as permissive
  for select
  to authenticated
using (public.util__auth_user_may_select_dataset(dataset_id));



  create policy "Workspace members can select their workspace's lookup usage"
  on "public"."workspaces__geocoding_usage"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));


CREATE TRIGGER tr__datasets__geocoded_addresses__set_updated_at BEFORE UPDATE ON public.datasets__geocoded_addresses FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__datasets__geocoding_bindings__delete_location_columns AFTER DELETE ON public.datasets__geocoding_bindings FOR EACH ROW EXECUTE FUNCTION public.datasets__geocoding_bindings__delete_location_columns();

CREATE TRIGGER tr__datasets__geocoding_bindings__set_updated_at BEFORE UPDATE ON public.datasets__geocoding_bindings FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__workspaces__geocoding_usage__set_updated_at BEFORE UPDATE ON public.workspaces__geocoding_usage FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.datasets__geocoding_bindings__delete_location_columns() from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) to "authenticated";
revoke all privileges on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) to "service_role";
revoke all privileges on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) to "service_role";
