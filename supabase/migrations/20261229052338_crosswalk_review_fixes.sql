drop function if exists "public"."rpc_crosswalks__save"(p_crosswalk_id uuid, p_settings jsonb, p_columns jsonb, p_layouts jsonb, p_datasets jsonb, p_mappings jsonb);

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_crosswalks__list_mappings(p_crosswalk_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with authorized_crosswalk as materialized (
    select c.id
    from public.crosswalks c
    where
      c.id = p_crosswalk_id and
      public.util__auth_user_meets_min_app_role (
        c.workspace_id,
        'data_sources'::public.app_type,
        'viewer'::public.role_level
      )
  ), visible_layouts as materialized (
    select l.id
    from authorized_crosswalk c
    join public.crosswalks__layouts l on l.crosswalk_id = c.id
    where public.crosswalks__can_view_layout (l.id)
  )
  select coalesce(jsonb_agg(to_jsonb(m) order by m.id), '[]'::jsonb)
  from public.crosswalks__mappings m
  join visible_layouts l on l.id = m.layout_id
  where m.crosswalk_id = p_crosswalk_id;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__check_preserved_layout_edits(p_crosswalk_id uuid, p_columns jsonb, p_layouts jsonb, p_preserved_layout_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from jsonb_to_recordset(p_layouts) as l (id uuid, is_reference boolean)
    where
      l.is_reference and
      not exists (
        select 1
        from public.crosswalks__layouts cl
        where cl.id = l.id and cl.crosswalk_id = p_crosswalk_id and cl.is_reference
      )
  ) or exists (
    select 1
    from public.crosswalks__mappings cm
    where
      cm.layout_id = any (p_preserved_layout_ids) and
      not exists (
        select 1
        from jsonb_to_recordset(p_columns) as c (id uuid)
        where c.id = cm.column_id
      )
  ) or exists (
    select 1
    from jsonb_to_recordset(p_columns) as c (id uuid, entry_id uuid)
    join public.crosswalks__columns cc on cc.id = c.id and cc.crosswalk_id = p_crosswalk_id
    join public.crosswalks__mappings cm on cm.column_id = cc.id
    where
      cm.layout_id = any (p_preserved_layout_ids) and
      cc.entry_id is distinct from c.entry_id and
      cm.fill ->> 'kind' = 'column'
  ) then
    raise exception 'This change affects layouts that hold only datasets you cannot open'
      using errcode = '42501', hint = 'crosswalk_has_hidden_layouts';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__visible_layout_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with caller_workspaces as (
    select wm.workspace_id
    from public.workspace_memberships wm
    where wm.user_id = (select auth.uid ())
    union
    select w.id
    from public.workspaces w
    where w.owner_id = (select auth.uid ())
  ), data_sources_workspaces as materialized (
    select workspace_id
    from caller_workspaces
    where public.util__auth_user_meets_min_app_role (
      workspace_id,
      'data_sources'::public.app_type,
      'viewer'::public.role_level
    )
  )
  select l.id
  from data_sources_workspaces w
  join public.crosswalks c on c.workspace_id = w.workspace_id
  join public.crosswalks__layouts l on l.crosswalk_id = c.id
  where public.crosswalks__can_view_layout (l.id);
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_crosswalks__save(p_crosswalk_id uuid, p_settings jsonb, p_columns jsonb, p_layouts jsonb, p_datasets jsonb, p_mappings jsonb)
 RETURNS TABLE(hidden_layout_count integer, hidden_layout_ids uuid[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid;
  v_unreadable_dataset_ids uuid[];
  v_preserved_layout_ids uuid[];
begin
  v_workspace_id := public.crosswalks__authorize (p_crosswalk_id);

  perform public.crosswalks__check_payload (p_settings, p_columns, p_layouts, p_datasets, p_mappings);
  -- Read once, under the lock, so every later step keeps the same datasets.
  v_unreadable_dataset_ids := public.crosswalks__get_unreadable_dataset_ids (p_crosswalk_id);
  v_preserved_layout_ids := public.crosswalks__get_preserved_layout_ids (p_crosswalk_id, p_layouts, v_unreadable_dataset_ids);
  perform public.crosswalks__check_preserved_layouts (p_crosswalk_id, p_columns, p_layouts, p_mappings, v_preserved_layout_ids);
  perform public.crosswalks__check_columns (p_crosswalk_id, v_workspace_id, p_settings, p_columns);
  perform public.crosswalks__check_layouts (p_crosswalk_id, p_layouts);
  perform public.crosswalks__check_reference_layout (p_layouts, v_preserved_layout_ids);
  perform public.crosswalks__check_datasets (v_workspace_id, p_layouts, p_datasets);
  perform public.crosswalks__check_mappings (p_crosswalk_id, p_columns, p_layouts, p_mappings);

  -- Layouts go after the memberships move, so a moved dataset keeps its own.
  perform public.crosswalks__write_columns (p_crosswalk_id, v_workspace_id, p_columns);
  perform public.crosswalks__write_layouts (p_crosswalk_id, v_workspace_id, p_layouts, v_preserved_layout_ids);
  perform public.crosswalks__write_datasets (p_crosswalk_id, v_workspace_id, p_datasets, v_unreadable_dataset_ids);
  perform public.crosswalks__delete_left_out_layouts (p_crosswalk_id, p_layouts, v_preserved_layout_ids);
  perform public.crosswalks__write_mappings (p_crosswalk_id, v_workspace_id, p_layouts, p_mappings);

  -- Always written, so `updated_at` moves on every save.
  update public.crosswalks
  set
    name = btrim(p_settings ->> 'name'),
    description = nullif(btrim(p_settings ->> 'description'), ''),
    codes_output_as = (p_settings ->> 'codes_output_as')::public.crosswalks__codes_output,
    adds_source_column = (p_settings ->> 'adds_source_column')::boolean
  where id = p_crosswalk_id;

  return query
  select
    count(*)::integer,
    coalesce(array_agg(l.id order by l.id) filter (where submitted.id is not null), '{}'::uuid[])
  from public.crosswalks__layouts l
  left join jsonb_to_recordset(p_layouts) as submitted (id uuid) on submitted.id = l.id
  where l.crosswalk_id = p_crosswalk_id and not public.crosswalks__can_view_layout (l.id);
end;
$function$
;



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_crosswalks__list_mappings(p_crosswalk_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_crosswalks__list_mappings(p_crosswalk_id uuid) to "authenticated";
revoke all privileges on function public.rpc_crosswalks__save(p_crosswalk_id uuid, p_settings jsonb, p_columns jsonb, p_layouts jsonb, p_datasets jsonb, p_mappings jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_crosswalks__save(p_crosswalk_id uuid, p_settings jsonb, p_columns jsonb, p_layouts jsonb, p_datasets jsonb, p_mappings jsonb) to "authenticated";
