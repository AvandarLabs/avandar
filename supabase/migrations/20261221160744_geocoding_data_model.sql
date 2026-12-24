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

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__address_key_max_bytes" CHECK ((octet_length(address_key) <= 2000)) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__address_key_max_bytes";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__address_key_not_blank" CHECK ((address_key ~ '[^[:space:]]'::text)) not valid;

alter table "public"."datasets__geocoded_addresses" validate constraint "datasets__geocoded_addresses__address_key_not_blank";

alter table "public"."datasets__geocoded_addresses" add constraint "datasets__geocoded_addresses__address_text_not_blank" CHECK ((address_text ~ '[^[:space:]]'::text)) not valid;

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

CREATE OR REPLACE FUNCTION public.dataset_columns__guard_location_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_binding_workspace_id uuid;
  v_role text;
  v_is_authenticated boolean;
begin
  select b.workspace_id
  into v_binding_workspace_id
  from public.datasets__geocoding_bindings b
  where
    b.dataset_id = old.dataset_id and
    old.id in (b.latitude_column_id, b.longitude_column_id, b.match_column_id);

  if not found then
    if tg_op = 'DELETE' then
      return old;
    end if;

    return new;
  end if;

  v_role := coalesce(nullif(current_setting('role', true), ''), 'none');
  v_is_authenticated := (
    v_role = 'authenticated' or
    (v_role = 'none' and session_user = 'authenticated')
  );

  if tg_op = 'UPDATE' then
    if v_is_authenticated and
      public.datasets__geocoding_bindings__caller_can_edit_dataset (old.dataset_id) is not true then
      raise exception 'Only an editor of this dataset can change its location columns'
        using errcode = '42501', hint = 'dataset_editor_required';
    end if;

    if new.id is distinct from old.id or
      new.dataset_id is distinct from old.dataset_id or
      new.workspace_id is distinct from v_binding_workspace_id or
      (v_is_authenticated and new.workspace_id is distinct from old.workspace_id) then
      raise exception 'A bound location column cannot change its identity or parent'
        using errcode = '23514', hint = 'location_column_identity_immutable';
    end if;

    return new;
  end if;

  if not exists (
    select 1
    from public.datasets ds
    where ds.id = old.dataset_id
  ) then
    return old;
  end if;

  if v_is_authenticated and (
    public.util__auth_user_may_select_dataset (old.dataset_id) is not true or
    public.util__auth_user_can_access_resource (
      'dataset'::public.resource_type,
      old.dataset_id,
      'admin'::public.role_level
    ) is not true
  ) then
    raise exception 'Only an admin of this dataset can remove its location columns'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__add_location_columns(p_dataset_id uuid, p_workspace_id uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_column_ids uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  v_latitude_name text := 'latitude';
  v_longitude_name text := 'longitude';
  v_match_name text;
  v_next_column_idx integer;
begin
  if public.datasets__auth_user_may_add_column (p_dataset_id) is not true then
    raise exception 'Adding columns to this dataset needs edit rights on its data source'
      using errcode = '42501', hint = 'data_sources_editor_required';
  end if;

  if public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id, 'latitude') is distinct from 'latitude' or
    public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id, 'longitude') is distinct from 'longitude' then
    v_latitude_name := public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id, 'location_latitude');
    v_longitude_name := public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id, 'location_longitude');
  end if;
  v_match_name := public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id, 'location_match');

  select coalesce(max(dc.column_idx), -1) + 1
  into v_next_column_idx
  from public.dataset_columns dc
  where dc.dataset_id = p_dataset_id;

  insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
  values
    (v_column_ids[1], p_dataset_id, p_workspace_id, v_latitude_name, v_latitude_name, 'DOUBLE', 'DOUBLE', 'double', v_next_column_idx),
    (v_column_ids[2], p_dataset_id, p_workspace_id, v_longitude_name, v_longitude_name, 'DOUBLE', 'DOUBLE', 'double', v_next_column_idx + 1),
    (v_column_ids[3], p_dataset_id, p_workspace_id, v_match_name, v_match_name, 'VARCHAR', 'VARCHAR', 'varchar', v_next_column_idx + 2);

  return v_column_ids;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__authorize_editor(p_dataset_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid;
begin
  if public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id) is not true then
    raise exception 'Only an editor of this dataset can change where its addresses are'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  select ds.workspace_id
  into v_workspace_id
  from public.datasets ds
  where ds.id = p_dataset_id
  for no key update;

  if v_workspace_id is null or
    public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id) is not true then
    raise exception 'Only an editor of this dataset can change where its addresses are'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  return v_workspace_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__caller_can_edit_dataset(p_dataset_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select
    p_dataset_id is not null and
    public.util__auth_user_may_select_dataset (p_dataset_id) is true and
    public.util__auth_user_can_access_resource (
      'dataset'::public.resource_type,
      p_dataset_id,
      'editor'::public.role_level
    ) is true;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__check_address_columns(p_dataset_id uuid, p_address_column_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from unnest(p_address_column_ids) as requested (column_id)
    where
      not exists (
        select 1
        from public.dataset_columns dc
        where dc.id = requested.column_id and dc.dataset_id = p_dataset_id
      ) or
      exists (
        select 1
        from public.datasets__geocoding_bindings b
        where
          b.dataset_id = p_dataset_id and
          requested.column_id in (b.latitude_column_id, b.longitude_column_id, b.match_column_id)
      )
  ) then
    raise exception 'Every address column must be a stored column of this dataset'
      using errcode = '22023', hint = 'column_not_in_dataset';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__check_settings(p_address_column_ids uuid[], p_country_code text, p_language text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_address_column_ids is null or
    array_ndims(p_address_column_ids) is distinct from 1 or
    array_lower(p_address_column_ids, 1) is distinct from 1 or
    cardinality(p_address_column_ids) not between 1 and 6 then
    raise exception 'The address columns, country, or language are not valid'
      using errcode = '22023', hint = 'geocoding_settings_invalid';
  end if;

  if array_position(p_address_column_ids, null) is not null or
    cardinality(p_address_column_ids) <> (
      select count(distinct requested.column_id)
      from unnest(p_address_column_ids) as requested (column_id)
    ) or
    p_country_code is null or
    p_country_code !~ '^[a-z]{2}$' or
    p_language is null or
    p_language !~ '^[a-z]{2}$' then
    raise exception 'The address columns, country, or language are not valid'
      using errcode = '22023', hint = 'geocoding_settings_invalid';
  end if;
end;
$function$
;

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

  delete from public.datasets__geocoded_addresses a
  where
    a.dataset_id = old.dataset_id;

  return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.datasets__geocoding_bindings__get_free_column_name(p_dataset_id uuid, p_base_name text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select candidate.column_name
  from (
    select p_base_name as column_name, 1 as attempt
    union all
    select p_base_name || '_' || series.suffix::text, series.suffix
    from generate_series(2, 999) as series (suffix)
  ) as candidate
  where not exists (
    select 1
    from public.dataset_columns dc
    where
      dc.dataset_id = p_dataset_id and
      (
        lower(dc.name) = lower(candidate.column_name) or
        lower(dc.original_name) = lower(candidate.column_name)
      )
  )
  order by candidate.attempt
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_datasets__clear_manual_location(p_dataset_id uuid, p_address_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.datasets__geocoding_bindings__authorize_editor (p_dataset_id);

  delete from public.datasets__geocoded_addresses a
  where
    a.dataset_id = p_dataset_id and
    a.address_key = p_address_key and
    a.source = 'manual'::public.datasets__geocoded_addresses__source;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_datasets__save_geocoding_binding(p_dataset_id uuid, p_address_column_ids uuid[], p_country_code text, p_language text)
 RETURNS public.datasets__geocoding_bindings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid;
  v_existing public.datasets__geocoding_bindings;
  v_column_ids uuid[];
  v_binding public.datasets__geocoding_bindings;
begin
  v_workspace_id := public.datasets__geocoding_bindings__authorize_editor (p_dataset_id);
  if exists (select 1 from public.datasets ds where ds.id = p_dataset_id and ds.source_type = 'virtual'::public.datasets__source_type) then
    raise exception 'Locations cannot be found for a virtual dataset'
      using errcode = '0A000', hint = 'dataset_source_unsupported';
  end if;
  perform public.datasets__geocoding_bindings__check_settings (p_address_column_ids, p_country_code, p_language);

  select *
  into v_existing
  from public.datasets__geocoding_bindings b
  where b.dataset_id = p_dataset_id
  for update;

  perform public.datasets__geocoding_bindings__check_address_columns (p_dataset_id, p_address_column_ids);

  if v_existing.id is null then
    v_column_ids := public.datasets__geocoding_bindings__add_location_columns (p_dataset_id, v_workspace_id);
    -- Locations left from earlier settings do not match these keys.
    delete from public.datasets__geocoded_addresses a where a.dataset_id = p_dataset_id;
    insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at)
    values (v_workspace_id, p_dataset_id, p_address_column_ids, p_country_code, p_language, v_column_ids[1], v_column_ids[2], v_column_ids[3], auth.uid (), now())
    returning * into strict v_binding;
    return v_binding;
  end if;

  if v_existing.address_column_ids is distinct from p_address_column_ids or
    v_existing.country_code is distinct from p_country_code then
    delete from public.datasets__geocoded_addresses a where a.dataset_id = p_dataset_id;
  end if;

  update public.datasets__geocoding_bindings b
  set address_column_ids = p_address_column_ids, country_code = p_country_code, language = p_language
  where b.id = v_existing.id
  returning * into strict v_binding;
  return v_binding;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_datasets__set_manual_location(p_dataset_id uuid, p_address_key text, p_address_text text, p_latitude double precision, p_longitude double precision, p_matched_label text)
 RETURNS public.datasets__geocoded_addresses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid;
  v_row public.datasets__geocoded_addresses;
begin
  v_workspace_id := public.datasets__geocoding_bindings__authorize_editor (p_dataset_id);

  -- Holds the settings row against concurrent cascade deletion through
  -- location column removal, preserving lock order datasets -> bindings.
  perform 1
  from public.datasets__geocoding_bindings b
  where b.dataset_id = p_dataset_id
  for key share;

  if not found then
    raise exception 'This dataset has no location settings yet'
      using errcode = 'P0002', hint = 'no_binding';
  end if;

  -- 2000 mirrors MAX_ADDRESS_KEY_BYTES in
  -- shared/utils/geocoding/geocoding.constants.ts.
  if p_address_key is null or
    p_address_key !~ '[^[:space:]]' or
    octet_length(p_address_key) > 2000 or
    p_address_text is null or
    p_address_text !~ '[^[:space:]]' or
    p_latitude is null or
    p_longitude is null or
    p_latitude not between -90 and 90 or
    p_longitude not between -180 and 180 then
    raise exception 'A location needs an address and coordinates in range'
      using errcode = '22023', hint = 'location_invalid';
  end if;

  insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
  values (
    v_workspace_id,
    p_dataset_id,
    p_address_key,
    p_address_text,
    'found'::public.datasets__geocoded_addresses__status,
    p_latitude,
    p_longitude,
    nullif(
      regexp_replace(
        coalesce(p_matched_label, ''),
        '^[[:space:]]+|[[:space:]]+$',
        '',
        'g'
      ),
      ''
    ),
    'manual'::public.datasets__geocoded_addresses__source
  )
  on conflict (dataset_id, address_key) do update
  set
    address_text = excluded.address_text,
    status = excluded.status,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    precision = null,
    matched_level = null,
    matched_label = excluded.matched_label,
    confidence = null,
    source = excluded.source
  returning * into strict v_row;

  return v_row;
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

CREATE OR REPLACE FUNCTION public.util__auth_user_may_select_dataset(p_dataset_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_ws uuid;
  v_owner uuid;
  v_restricted boolean;
  v_app_role public.role_level;
  v_editor_rank int := public.util__role_level_rank ('editor'::public.role_level);
  v_user_rank int;
  v_has_share boolean;
begin
  if v_uid is null then
    return false;
  end if;

  select
    ds.workspace_id,
    ds.owner_id,
    coalesce(ds.is_restricted, false)
  into v_ws, v_owner, v_restricted
  from
    public.datasets ds
  where
    ds.id = p_dataset_id;

  if v_ws is null then
    return false;
  end if;

  if not exists (
    select
      1
    from
      public.workspace_memberships wm
    where
      wm.workspace_id = v_ws and
      wm.user_id = v_uid
  ) then
    return false;
  end if;

  if not public.util__auth_user_can_access_resource (
    'dataset'::public.resource_type,
    p_dataset_id,
    'viewer'::public.role_level
  ) then
    return false;
  end if;

  if public.util__can_manage_workspace_settings (v_ws) then
    return true;
  end if;

  if v_owner = v_uid then
    return true;
  end if;

  select exists (
    select
      1
    from
      public.resource_shares rs
    where
      rs.workspace_id = v_ws and
      rs.resource_type = 'dataset'::public.resource_type and
      rs.resource_id = p_dataset_id and
      (
        rs.principal_type = 'workspace'::public.share_principal_type or
        (
          rs.principal_type = 'user'::public.share_principal_type and
          rs.principal_id = v_uid
        ) or
        (
          rs.principal_type = 'user_group'::public.share_principal_type and
          exists (
            select
              1
            from
              public.user_group_memberships ugm
            where
              ugm.user_group_id = rs.principal_id and
              ugm.user_id = v_uid
          ) and
          (
            rs.requires_app_access = false or
            public.util__get_auth_user_app_role (
              v_ws,
              'data_sources'::public.app_type
            ) is not null
          )
        )
      )
  )
  into v_has_share;

  -- Restricted rows never inherit workspace app roles; require a share grant.
  if v_restricted then
    return coalesce(v_has_share, false);
  end if;

  v_app_role := public.util__get_auth_user_app_role (
    v_ws,
    'data_sources'::public.app_type
  );
  v_user_rank := coalesce(public.util__role_level_rank (v_app_role), 0);

  if v_user_rank < v_editor_rank then
    return true;
  end if;

  if v_has_share then
    return true;
  end if;

  return false;
end;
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


CREATE TRIGGER tr__dataset_columns__guard_location_columns BEFORE DELETE OR UPDATE ON public.dataset_columns FOR EACH ROW EXECUTE FUNCTION public.dataset_columns__guard_location_columns();

CREATE TRIGGER tr__datasets__geocoded_addresses__set_updated_at BEFORE UPDATE ON public.datasets__geocoded_addresses FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__datasets__geocoding_bindings__delete_location_columns AFTER DELETE ON public.datasets__geocoding_bindings FOR EACH ROW EXECUTE FUNCTION public.datasets__geocoding_bindings__delete_location_columns();

CREATE TRIGGER tr__datasets__geocoding_bindings__set_updated_at BEFORE UPDATE ON public.datasets__geocoding_bindings FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__workspaces__geocoding_usage__set_updated_at BEFORE UPDATE ON public.workspaces__geocoding_usage FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.dataset_columns__guard_location_columns() from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__add_location_columns(p_dataset_id uuid, p_workspace_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__authorize_editor(p_dataset_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__caller_can_edit_dataset(p_dataset_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__check_address_columns(p_dataset_id uuid, p_address_column_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__check_settings(p_address_column_ids uuid[], p_country_code text, p_language text) from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__delete_location_columns() from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoding_bindings__get_free_column_name(p_dataset_id uuid, p_base_name text) from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_datasets__clear_manual_location(p_dataset_id uuid, p_address_key text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_datasets__clear_manual_location(p_dataset_id uuid, p_address_key text) to "authenticated";
revoke all privileges on function public.rpc_datasets__save_geocoding_binding(p_dataset_id uuid, p_address_column_ids uuid[], p_country_code text, p_language text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_datasets__save_geocoding_binding(p_dataset_id uuid, p_address_column_ids uuid[], p_country_code text, p_language text) to "authenticated";
revoke all privileges on function public.rpc_datasets__set_manual_location(p_dataset_id uuid, p_address_key text, p_address_text text, p_latitude double precision, p_longitude double precision, p_matched_label text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_datasets__set_manual_location(p_dataset_id uuid, p_address_key text, p_address_text text, p_latitude double precision, p_longitude double precision, p_matched_label text) to "authenticated";
revoke all privileges on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_workspaces__get_geocoding_allowance(p_workspace_id uuid) to "authenticated";
revoke all privileges on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.util__geocoding_monthly_allowance(p_workspace_id uuid) to "service_role";
revoke all privileges on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.workspaces__geocoding_usage__used_this_month(p_workspace_id uuid) to "service_role";
