/**
 * How many of the crosswalk's layouts hold only datasets the caller cannot
 * view. The crosswalk view shows the count, keeps the reference and the
 * columns locked while it is above zero, and infers a hidden reference
 * from a count above zero with no visible reference.
 *
 * SECURITY DEFINER because the hidden layouts are exactly the rows RLS
 * hides from the caller. It answers only a count, never ids or content,
 * and only to a Data Sources editor of the crosswalk's workspace: a
 * missing crosswalk and a forbidden one raise the same error, as in the
 * other crosswalk RPCs. It takes no lock.
 *
 * @param p_crosswalk_id The crosswalk to ask about.
 * @returns The number of layouts hidden from the caller.
 */
create or replace function public.rpc_crosswalks__count_hidden_layouts (p_crosswalk_id uuid) returns integer language plpgsql stable security definer
set
  search_path = '' as $$
begin
  perform public.crosswalks__require_editor (p_crosswalk_id);

  return (
    select count(*)::integer
    from public.crosswalks__layouts l
    where
      l.crosswalk_id = p_crosswalk_id and
      not public.crosswalks__can_view_layout (l.id)
  );
end;
$$;

revoke
execute on function public.rpc_crosswalks__count_hidden_layouts (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

-- `authenticated` only. The function checks Data Sources editor itself.
grant
execute on function public.rpc_crosswalks__count_hidden_layouts (uuid) to authenticated;
