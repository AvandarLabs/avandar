/**
 * Removes a hand-placed location, so the address is not located yet and
 * the next run looks it up. A lookup result for the same key is left as it
 * is, and a key with no hand-placed location is not an error.
 *
 * SECURITY DEFINER: the found locations table has no write policy. The
 * function checks dataset visibility and edit rights itself.
 */
create or replace function public.rpc_datasets__clear_manual_location (p_dataset_id uuid, p_address_key text) returns void language plpgsql security definer
set
  search_path = '' as $$
begin
  perform public.datasets__geocoding_bindings__authorize_editor (p_dataset_id);

  delete from public.datasets__geocoded_addresses a
  where
    a.dataset_id = p_dataset_id and
    a.address_key = p_address_key and
    a.source = 'manual'::public.datasets__geocoded_addresses__source;
end;
$$;

-- `authenticated` only. The function checks dataset visibility and edit
-- rights itself.
revoke
execute on function public.rpc_datasets__clear_manual_location (uuid, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_datasets__clear_manual_location (uuid, text) to authenticated;
