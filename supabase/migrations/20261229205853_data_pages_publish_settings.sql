  create table "public"."data_pages__publish_settings" (
    "data_page_id" uuid not null,
    "settings" jsonb not null,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."data_pages__publish_settings" enable row level security;

CREATE UNIQUE INDEX data_pages__publish_settings_pkey ON public.data_pages__publish_settings USING btree (data_page_id);

alter table "public"."data_pages__publish_settings" add constraint "data_pages__publish_settings_pkey" PRIMARY KEY using index "data_pages__publish_settings_pkey";

alter table "public"."data_pages__publish_settings" add constraint "data_pages__publish_settings__has_version" CHECK (((jsonb_typeof(settings) = 'object'::text) AND (settings ? 'version'::text) AND (jsonb_typeof((settings -> 'version'::text)) = 'number'::text) AND (settings ? 'slices'::text) AND (jsonb_typeof((settings -> 'slices'::text)) = 'object'::text))) not valid;

alter table "public"."data_pages__publish_settings" validate constraint "data_pages__publish_settings__has_version";

alter table "public"."data_pages__publish_settings" add constraint "data_pages__publish_settings_data_page_id_fkey" FOREIGN KEY (data_page_id) REFERENCES public.dashboards(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."data_pages__publish_settings" validate constraint "data_pages__publish_settings_data_page_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.dashboards__keep_publish_settings_apart()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_snapshot_is_changing boolean;
begin
  if not (new.config ? 'publish_config') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_snapshot_is_changing := new.snapshot_revision is not null;
  else
    v_snapshot_is_changing := new.snapshot_revision is distinct from old.snapshot_revision;
  end if;

  if new.snapshot_revision is not null and v_snapshot_is_changing then
    raise exception 'Publish settings are stored in data_pages__publish_settings'
      using errcode = '23514',
        hint = 'publish_settings_moved';
  end if;

  new.config := new.config - 'publish_config';
  return new;
end;
$function$
;

grant insert on table "public"."data_pages__publish_settings" to "authenticated";

grant select on table "public"."data_pages__publish_settings" to "authenticated";

grant delete on table "public"."data_pages__publish_settings" to "service_role";

grant insert on table "public"."data_pages__publish_settings" to "service_role";

grant select on table "public"."data_pages__publish_settings" to "service_role";

grant update on table "public"."data_pages__publish_settings" to "service_role";


  create policy "Page editors can add publish settings"
  on "public"."data_pages__publish_settings"
  as permissive
  for insert
  to authenticated
with check ((public.util__auth_user_may_select_dashboard(data_page_id) AND public.util__auth_user_can_update_resource('dashboard'::public.resource_type, data_page_id)));



  create policy "Page editors can change publish settings"
  on "public"."data_pages__publish_settings"
  as permissive
  for update
  to authenticated
using ((public.util__auth_user_may_select_dashboard(data_page_id) AND public.util__auth_user_can_update_resource('dashboard'::public.resource_type, data_page_id)))
with check ((public.util__auth_user_may_select_dashboard(data_page_id) AND public.util__auth_user_can_update_resource('dashboard'::public.resource_type, data_page_id)));



  create policy "Page editors can read publish settings"
  on "public"."data_pages__publish_settings"
  as permissive
  for select
  to authenticated
using ((public.util__auth_user_may_select_dashboard(data_page_id) AND public.util__auth_user_can_update_resource('dashboard'::public.resource_type, data_page_id)));


CREATE TRIGGER tr__dashboards__keep_publish_settings_apart BEFORE INSERT OR UPDATE OF config, snapshot_revision ON public.dashboards FOR EACH ROW EXECUTE FUNCTION private.dashboards__keep_publish_settings_apart();

CREATE TRIGGER tr__data_pages__publish_settings__set_updated_at BEFORE UPDATE ON public.data_pages__publish_settings FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges (settings) on table public.data_pages__publish_settings from public, anon, authenticated, service_role;
grant UPDATE (settings) on table public.data_pages__publish_settings to "authenticated";
revoke all privileges on function private.dashboards__keep_publish_settings_apart() from public, anon, authenticated, service_role;

-- This data transition accompanies the generated schema migration because
-- schema comparison does not produce row updates.
-- Move the settings saved inside a page to their own row. Settings this cannot
-- read stop the migration, so no page continues without them. A null counts as
-- nothing chosen.
do $$
declare
  v_unreadable_page_ids text;
begin
  with
    stored as (
      select
        d.id,
        d.config -> 'publish_config' as publish_config
      from
        public.dashboards d
      where
        d.config ? 'publish_config' and
        jsonb_typeof(d.config -> 'publish_config') <> 'null'
    ),
    slices as (
      select
        stored.id,
        slice.value,
        regexp_replace(lower(slice.key), '[^0-9a-f]', '', 'g') as dataset_hex
      from
        stored
        cross join lateral jsonb_each(
          case jsonb_typeof(stored.publish_config -> 'slices')
            when 'object' then stored.publish_config -> 'slices'
            else '{}'::jsonb
          end
        ) as slice
    ),
    unreadable as (
      select
        stored.id
      from
        stored
      where
        jsonb_typeof(stored.publish_config) <> 'object' or
        jsonb_typeof(stored.publish_config -> 'slices') not in ('object', 'null')
      union
      select
        slices.id
      from
        slices
      where
        length(slices.dataset_hex) <> 32 or
        slices.value ->> 'mode' is null or
        slices.value ->> 'mode' not in ('queried', 'all_columns', 'custom') or
        (
          slices.value ->> 'mode' = 'custom' and
          (
            case
              when jsonb_typeof(slices.value -> 'columns') = 'array' then
                exists (
                  select 1
                  from jsonb_array_elements(slices.value -> 'columns') as c(value)
                  where jsonb_typeof(c.value) <> 'string'
                )
              else true
            end or
            case
              when jsonb_typeof(slices.value -> 'row_filters') = 'array' then
                exists (
                  select 1
                  from jsonb_array_elements(slices.value -> 'row_filters') as f(value)
                  where
                    jsonb_typeof(f.value) <> 'object' or
                    coalesce(f.value ->> 'kind', '') not in ('enum', 'range_number', 'range_date') or
                    jsonb_typeof(f.value -> 'column_name') is distinct from 'string' or
                    length(f.value ->> 'column_name') = 0 or
                    (
                      f.value ? 'id' and
                      jsonb_typeof(f.value -> 'id') not in ('null', 'string')
                    ) or
                    (
                      f.value ->> 'kind' = 'enum' and
                      case
                        when jsonb_typeof(f.value -> 'values') = 'array' then
                          exists (
                            select 1
                            from jsonb_array_elements(f.value -> 'values') as v(value)
                            where jsonb_typeof(v.value) <> 'string'
                          )
                        else true
                      end
                    ) or
                    (
                      f.value ->> 'kind' = 'range_number' and
                      (
                        (
                          f.value ? 'min' and
                          jsonb_typeof(f.value -> 'min') not in ('null', 'number')
                        ) or
                        (
                          f.value ? 'max' and
                          jsonb_typeof(f.value -> 'max') not in ('null', 'number')
                        )
                      )
                    ) or
                    (
                      f.value ->> 'kind' = 'range_date' and
                      (
                        (
                          f.value ? 'start' and
                          jsonb_typeof(f.value -> 'start') not in ('null', 'string')
                        ) or
                        (
                          f.value ? 'end' and
                          jsonb_typeof(f.value -> 'end') not in ('null', 'string')
                        )
                      )
                    )
                )
              else true
            end
          )
        )
      union
      -- Two keys for one dataset: only one of them could be kept.
      select
        slices.id
      from
        slices
      group by
        slices.id,
        slices.dataset_hex
      having
        count(*) > 1
    )
  select string_agg(unreadable.id::text, ', ' order by unreadable.id)
  into v_unreadable_page_ids
  from unreadable;

  if v_unreadable_page_ids is not null then
    raise exception 'Saved publish settings cannot be read for: %', v_unreadable_page_ids;
  end if;
end;
$$;

insert into public.data_pages__publish_settings (data_page_id, settings)
select
  d.id,
  jsonb_build_object(
    'version', 1,
    'slices', jsonb_object_agg(
      regexp_replace(lower(slice.key), '[^0-9a-f]', '', 'g')::uuid::text,
      case
        when jsonb_typeof(slice.value -> 'row_filters') = 'array' then
          (slice.value - 'row_filters') || jsonb_build_object(
            'rowFilters',
            coalesce(
              (
                select
                  jsonb_agg(
                    jsonb_strip_nulls(
                      (filter.value - 'column_name') ||
                      jsonb_build_object('columnName', filter.value -> 'column_name')
                    )
                    order by filter.ordinality
                  )
                from
                  jsonb_array_elements(slice.value -> 'row_filters')
                    with ordinality as filter
              ),
              '[]'::jsonb
            )
          )
        else slice.value
      end
    )
  )
from
  public.dashboards d
  cross join lateral jsonb_each(
    case jsonb_typeof(d.config #> '{publish_config,slices}')
      when 'object' then d.config #> '{publish_config,slices}'
      else '{}'::jsonb
    end
  ) as slice
group by
  d.id;

-- Moving a setting is not an edit, so `updated_at` keeps its value. In one
-- block, because the desktop migration is generated from this file and SQLite
-- cannot turn a trigger off.
do $$
begin
  alter table public.dashboards disable trigger tr_dashboards__set_updated_at;

  update public.dashboards
  set config = config - 'publish_config'
  where config ? 'publish_config';

  alter table public.dashboards enable trigger tr_dashboards__set_updated_at;
end;
$$;
