/**
 * Places one address of a dataset by hand and returns the saved row. The
 * review screen calls it when an editor fixes or adds a location. It
 * replaces any lookup result for the same key, and a later lookup never
 * overwrites it. A blank `p_matched_label` is stored as null.
 *
 * SECURITY DEFINER: the found locations table has no write policy. The
 * function checks dataset visibility and edit rights itself.
 */
create or replace function public.rpc_datasets__set_manual_location (
  p_dataset_id uuid,
  p_address_key text,
  p_address_text text,
  p_latitude double precision,
  p_longitude double precision,
  p_matched_label text
) returns public.datasets__geocoded_addresses language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- `authenticated` only. The function checks dataset visibility and edit
-- rights itself.
revoke
execute on function public.rpc_datasets__set_manual_location (
  uuid,
  text,
  text,
  double precision,
  double precision,
  text
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_datasets__set_manual_location (
  uuid,
  text,
  text,
  double precision,
  double precision,
  text
) to authenticated;
