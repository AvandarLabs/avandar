/**
 * Saves the editor's draft from its expected revision and returns the next
 * revision. Expected revision 0 creates the first draft. A stale save changes
 * nothing and reports `stale_draft`.
 *
 * The page's name follows its draft title while it is neither published nor
 * being published. After that only publishing changes what readers see.
 * A null type leaves the page type alone. An active snapshot transition
 * also leaves it alone.
 */
create or replace function public.rpc_data_pages__save_draft (
  p_data_page_id uuid,
  p_expected_revision bigint,
  p_document jsonb,
  p_page_type public.data_page_type default null
) returns bigint language plpgsql security invoker
set
  search_path = '' as $$
declare
  v_revision bigint;
  v_title text := btrim(p_document -> 'header' ->> 'title');
  v_rename_required boolean;
  v_type_change_required boolean;
begin
  if not (
    public.util__auth_user_can_update_resource ('data_page'::public.resource_type, p_data_page_id) and
    public.util__auth_user_may_select_data_page (p_data_page_id) and
    public.data_pages__auth_user_has_draft_grant (p_data_page_id)
  ) then
    raise exception 'You cannot edit this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  -- Always lock the page before its draft. A stale first insert also locks
  -- the page in its trigger before waiting on the draft's unique key.
  select
    p.visibility = 'draft'::public.data_page_visibility and
    p.snapshot_transition_kind is null and
    v_title <> '' and
    p.name is distinct from v_title,
    p_page_type is not null and
    p.snapshot_transition_kind is null and
    p.page_type <> p_page_type
  into v_rename_required, v_type_change_required
  from public.data_pages p
  where p.id = p_data_page_id
  for no key update;

  if not found then
    raise exception 'You cannot edit this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  if p_expected_revision = 0 then
    insert into public.data_pages__drafts as d (data_page_id, document, revision)
    values (p_data_page_id, p_document, 1)
    on conflict (data_page_id) do nothing
    returning d.revision into v_revision;
  else
    update public.data_pages__drafts d
    set document = p_document, revision = d.revision + 1
    where d.data_page_id = p_data_page_id and d.revision = p_expected_revision
    returning d.revision into v_revision;
  end if;

  if v_revision is null then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;

  if v_rename_required then
    update public.data_pages p
    set name = v_title
    where p.id = p_data_page_id;

    -- Access can change after the draft write. A required rename must succeed
    -- with it, or the exception rolls back the draft as well.
    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  end if;

  if v_type_change_required then
    update public.data_pages p
    set page_type = p_page_type
    where p.id = p_data_page_id;

    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  end if;

  return v_revision;
end;
$$;

revoke
execute on function public.rpc_data_pages__save_draft (
  uuid,
  bigint,
  jsonb,
  public.data_page_type
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_data_pages__save_draft (
  uuid,
  bigint,
  jsonb,
  public.data_page_type
) to authenticated;
