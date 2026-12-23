/**
 * How one dataset's addresses are read to find their locations: the
 * address columns, most specific first, the country, and the language. It
 * owns three `dataset_columns` rows (latitude, longitude, location match)
 * that the stored file does not have and that are filled when the dataset
 * loads. Readers of the dataset select it. Only
 * `rpc_datasets__save_geocoding_binding` writes it.
 *
 * `consented_by` and `consented_at` record who first agreed to send this
 * dataset's addresses to the lookup service. `consented_by` has no foreign
 * key: it is a record of who agreed, and must not block deleting that user.
 */
create table public.datasets__geocoding_bindings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  dataset_id uuid not null unique,
  address_column_ids uuid[] not null,
  country_code text not null,
  language text not null,
  latitude_column_id uuid not null,
  longitude_column_id uuid not null,
  match_column_id uuid not null,
  consented_by uuid not null,
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dataset_id, workspace_id) references public.datasets (id, workspace_id) on update cascade on delete cascade,
  foreign key (latitude_column_id, dataset_id) references public.dataset_columns (id, dataset_id) on update no action on delete cascade,
  foreign key (longitude_column_id, dataset_id) references public.dataset_columns (id, dataset_id) on update no action on delete cascade,
  foreign key (match_column_id, dataset_id) references public.dataset_columns (id, dataset_id) on update no action on delete cascade,
  -- Mirrors MAX_ADDRESS_COLUMNS in
  -- shared/utils/geocoding/geocoding.constants.ts.
  constraint datasets__geocoding_bindings__address_column_count check (
    array_ndims(address_column_ids) = 1 and
    cardinality(address_column_ids) between 1 and 6
  ),
  constraint datasets__geocoding_bindings__address_column_ids_not_null check (
    case
      when array_ndims(address_column_ids) = 1 then array_position(address_column_ids, null) is null
      else false
    end
  ),
  constraint datasets__geocoding_bindings__distinct_location_columns check (
    latitude_column_id <> longitude_column_id and
    latitude_column_id <> match_column_id and
    longitude_column_id <> match_column_id
  ),
  constraint datasets__geocoding_bindings__location_columns_not_addresses check (
    not (
      latitude_column_id = any (address_column_ids) or
      longitude_column_id = any (address_column_ids) or
      match_column_id = any (address_column_ids)
    )
  ),
  constraint datasets__geocoding_bindings__country_code_format check (country_code ~ '^[a-z]{2}$'),
  constraint datasets__geocoding_bindings__language_format check (language ~ '^[a-z]{2}$')
);

alter table public.datasets__geocoding_bindings enable row level security;

-- Signed-in users read only. Writes go through the save RPC.
grant
select
  on table public.datasets__geocoding_bindings to authenticated;

grant
select
,
  insert,
update,
delete on table public.datasets__geocoding_bindings to service_role;

-- Settings follow their dataset: a reader who cannot see a dataset never
-- sees how its addresses are read.
create policy "Dataset viewers can select their location settings" on public.datasets__geocoding_bindings for
select
  to authenticated using (
    public.util__auth_user_may_select_dataset (
      public.datasets__geocoding_bindings.dataset_id
    )
  );

create trigger tr__datasets__geocoding_bindings__set_updated_at before
update on public.datasets__geocoding_bindings for each row
execute function public.util__set_updated_at ();

create index idx_datasets__geocoding_bindings__latitude_column_id on public.datasets__geocoding_bindings (latitude_column_id);

create index idx_datasets__geocoding_bindings__longitude_column_id on public.datasets__geocoding_bindings (longitude_column_id);

create index idx_datasets__geocoding_bindings__match_column_id on public.datasets__geocoding_bindings (match_column_id);

/**
 * Whether the caller can both see and edit `p_dataset_id`. Checking
 * visibility alongside the resource role keeps an unshared workspace-wide
 * editor from modifying another member's unrestricted dataset.
 */
create or replace function public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id uuid) returns boolean language sql stable
set
  search_path = '' as $$
  select
    p_dataset_id is not null and
    public.util__auth_user_may_select_dataset (p_dataset_id) is true and
    public.util__auth_user_can_access_resource (
      'dataset'::public.resource_type,
      p_dataset_id,
      'editor'::public.role_level
    ) is true;
$$;

-- Internal to the location RPCs and trigger guards, which run as their
-- owner.
revoke
execute on function public.datasets__geocoding_bindings__caller_can_edit_dataset (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Deletes the three location columns and the dataset's found locations when
 * settings are deleted. Removing any one of the location columns removes
 * the settings through its foreign key, so cleaning up both prevents
 * orphaned location columns and stale found locations from remaining on the
 * dataset.
 *
 * SECURITY DEFINER so the cleanup runs whoever removed the settings or the
 * first location column.
 */
create or replace function public.datasets__geocoding_bindings__delete_location_columns () returns trigger language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no
-- Data API role needs a grant for the trigger to fire.
revoke
execute on function public.datasets__geocoding_bindings__delete_location_columns ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__datasets__geocoding_bindings__delete_location_columns
after delete on public.datasets__geocoding_bindings for each row
execute function public.datasets__geocoding_bindings__delete_location_columns ();

/**
 * Protects bound location columns on `public.dataset_columns` from
 * unauthorized updates or deletions and keeps their identity columns
 * (`id`, `dataset_id`, `workspace_id`) immutable while bound.
 *
 * SECURITY DEFINER so the guard inspects `public.datasets__geocoding_bindings`
 * and `public.datasets` directly regardless of the caller's table policies.
 */
create or replace function public.dataset_columns__guard_location_columns () returns trigger language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no
-- Data API role needs a grant for the trigger to fire.
revoke
execute on function public.dataset_columns__guard_location_columns ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__dataset_columns__guard_location_columns before
update or
delete on public.dataset_columns for each row
execute function public.dataset_columns__guard_location_columns ();

/**
 * Checks visibility and edit rights for `p_dataset_id`, locks the
 * `public.datasets` row (`FOR NO KEY UPDATE`), and re-checks visibility
 * and edit rights after acquiring the lock. Missing datasets and
 * unauthorized callers raise the same error to avoid revealing hidden
 * datasets.
 *
 * SECURITY DEFINER so the row lock reads `public.datasets` directly after
 * the visibility and edit checks pass.
 *
 * @returns The dataset's workspace id.
 */
create or replace function public.datasets__geocoding_bindings__authorize_editor (p_dataset_id uuid) returns uuid language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Internal to the location RPCs, which run as their owner.
revoke
execute on function public.datasets__geocoding_bindings__authorize_editor (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The first of `p_base_name`, `p_base_name_2`, `p_base_name_3`, and so on
 * that no column of the dataset uses as its display name or its stored
 * name, compared without case. Location columns get their names from it,
 * so a new column never shadows a stored one, even a renamed one.
 */
create or replace function public.datasets__geocoding_bindings__get_free_column_name (p_dataset_id uuid, p_base_name text) returns text language sql stable
set
  search_path = '' as $$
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
$$;

-- Internal to the save RPC.
revoke
execute on function public.datasets__geocoding_bindings__get_free_column_name (uuid, text)
from
  public,
  anon,
  authenticated,
  service_role;
