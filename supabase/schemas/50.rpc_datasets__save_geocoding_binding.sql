/**
 * Raises unless the settings are well formed: a one-dimensional array of
 * one to six distinct address columns with no null, and a country and a
 * language that are each two lowercase letters. Six mirrors
 * MAX_ADDRESS_COLUMNS in shared/utils/geocoding/geocoding.constants.ts.
 */
create or replace function public.datasets__geocoding_bindings__check_settings (
  p_address_column_ids uuid[],
  p_country_code text,
  p_language text
) returns void language plpgsql
set
  search_path = '' as $$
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
$$;

revoke
execute on function public.datasets__geocoding_bindings__check_settings (uuid[], text, text)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Raises unless every address column is a column of the dataset and none
 * is one of the dataset's own location columns.
 */
create or replace function public.datasets__geocoding_bindings__check_address_columns (
  p_dataset_id uuid,
  p_address_column_ids uuid[]
) returns void language plpgsql
set
  search_path = '' as $$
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
$$;

revoke
execute on function public.datasets__geocoding_bindings__check_address_columns (uuid, uuid[])
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Adds the latitude, longitude, and location match columns after the
 * dataset's last column. The coordinates take `latitude` and `longitude`
 * when both are free, otherwise `location_latitude` and
 * `location_longitude`; the map recognizes both pairs. Raises for a Postgres
 * table dataset when the caller cannot edit its data source, the same rule
 * the `dataset_columns` insert policy applies.
 *
 * @returns The new column ids: latitude, longitude, location match.
 */
create or replace function public.datasets__geocoding_bindings__add_location_columns (p_dataset_id uuid, p_workspace_id uuid) returns uuid[] language plpgsql
set
  search_path = '' as $$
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
$$;

revoke
execute on function public.datasets__geocoding_bindings__add_location_columns (uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Saves how a dataset's addresses are read to find their locations, and
 * returns the saved settings. The flow that finds locations calls it
 * before a run.
 *
 * The first save adds the three location columns and records who agreed to
 * send the addresses. A later save that changes the address columns, their
 * order included, or the country deletes the dataset's found locations,
 * because their keys no longer mean the same addresses. Changing only the
 * language keeps them.
 *
 * SECURITY DEFINER: the settings table has no write policy. The function
 * checks dataset visibility and edit rights itself.
 */
create or replace function public.rpc_datasets__save_geocoding_binding (
  p_dataset_id uuid,
  p_address_column_ids uuid[],
  p_country_code text,
  p_language text
) returns public.datasets__geocoding_bindings language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- `authenticated` only. The function checks dataset visibility and edit
-- rights itself.
revoke
execute on function public.rpc_datasets__save_geocoding_binding (uuid, uuid[], text, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_datasets__save_geocoding_binding (uuid, uuid[], text, text) to authenticated;
