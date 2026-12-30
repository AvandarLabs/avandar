drop policy "Data Sources viewers can select crosswalk layouts" on "public"."crosswalks__layouts";

drop policy "Data Sources viewers can select crosswalk mappings" on "public"."crosswalks__mappings";

drop function if exists "public"."crosswalks__check_datasets"(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb, p_datasets jsonb);

drop function if exists "public"."crosswalks__delete_left_out_layouts"(p_crosswalk_id uuid, p_layouts jsonb);

drop function if exists "public"."crosswalks__write_datasets"(p_crosswalk_id uuid, p_workspace_id uuid, p_datasets jsonb);

drop function if exists "public"."crosswalks__write_layouts"(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb);

drop function if exists "public"."crosswalks__write_mappings"(p_crosswalk_id uuid, p_workspace_id uuid, p_mappings jsonb);

drop index if exists "public"."idx_crosswalks__datasets__layout_id";

CREATE INDEX idx_crosswalks__datasets__layout_id_dataset_id ON public.crosswalks__datasets USING btree (layout_id, dataset_id);

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.crosswalks__can_view_layout(p_layout_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    not exists (
      select 1
      from public.crosswalks__datasets cd
      where cd.layout_id = p_layout_id
    ) or
    exists (
      select 1
      from public.crosswalks__datasets cd
      where
        cd.layout_id = p_layout_id and
        public.util__auth_user_can_access_resource (
          'dataset'::public.resource_type,
          cd.dataset_id,
          'viewer'::public.role_level
        )
    );
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__check_datasets(p_workspace_id uuid, p_layouts jsonb, p_datasets jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from jsonb_to_recordset(p_datasets) as d (layout_id uuid)
    where not exists (
      select 1
      from jsonb_to_recordset(p_layouts) as l (id uuid)
      where l.id = d.layout_id
    )
  ) then
    raise exception 'Every dataset must join a layout saved with it'
      using errcode = '23514', hint = 'item_not_in_crosswalk';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_datasets) as d (dataset_id uuid)
    left join public.datasets ds on ds.id = d.dataset_id and ds.workspace_id = p_workspace_id
    where
      ds.id is null or
      not public.util__auth_user_can_access_resource (
        'dataset'::public.resource_type,
        d.dataset_id,
        'viewer'::public.role_level
      )
  ) then
    raise exception 'Every dataset must be one you can open in this workspace'
      using errcode = '42501', hint = 'dataset_not_readable';
  end if;

  -- A combined dataset reads every member, so no crosswalk's combined
  -- dataset can be one: two crosswalks could otherwise feed each other.
  if exists (
    select 1
    from jsonb_to_recordset(p_datasets) as d (dataset_id uuid)
    join public.crosswalks c on c.output_dataset_id = d.dataset_id
  ) then
    raise exception 'A combined dataset cannot be one of the datasets a crosswalk combines'
      using errcode = '23514', hint = 'output_dataset_in_crosswalk';
  end if;
end;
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
      cm.fill ->> 'code_list_id' is not null
  ) then
    raise exception 'This change affects layouts that hold only datasets you cannot open'
      using errcode = '42501', hint = 'crosswalk_has_hidden_layouts';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__check_preserved_layouts(p_crosswalk_id uuid, p_columns jsonb, p_layouts jsonb, p_mappings jsonb, p_preserved_layout_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from jsonb_to_recordset(p_layouts) as l (id uuid)
    join public.crosswalks__layouts cl on cl.id = l.id and cl.crosswalk_id = p_crosswalk_id
    where not public.crosswalks__can_view_layout (cl.id)
  ) or exists (
    select 1
    from jsonb_to_recordset(p_mappings) as m (id uuid)
    join public.crosswalks__mappings cm on cm.id = m.id
    where cm.layout_id = any (p_preserved_layout_ids)
  ) then
    raise exception 'A layout or mapping in this save belongs only to datasets you cannot open'
      using errcode = '42501', hint = 'dataset_not_readable';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_layouts) as l (signature text)
    join public.crosswalks__layouts cl on cl.signature = l.signature
    where cl.id = any (p_preserved_layout_ids)
  ) then
    raise exception 'A layout with these columns already holds only datasets you cannot open'
      using errcode = '23505', hint = 'layout_used_by_unreadable_dataset';
  end if;

  -- A kept layout's dependencies are checked by
  -- `crosswalks__check_preserved_layout_edits`.
  if cardinality(p_preserved_layout_ids) > 0 then
    perform public.crosswalks__check_preserved_layout_edits (p_crosswalk_id, p_columns, p_layouts, p_preserved_layout_ids);
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__check_reference_layout(p_layouts jsonb, p_preserved_layout_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- A crosswalk with no datasets yet has no layouts, and no reference.
  if (
    jsonb_array_length(p_layouts) > 0 or
    cardinality(p_preserved_layout_ids) > 0
  ) and (
    (
      select count(*)
      from jsonb_to_recordset(p_layouts) as l (is_reference boolean)
      where l.is_reference
    ) + (
      select count(*)
      from public.crosswalks__layouts cl
      where cl.id = any (p_preserved_layout_ids) and cl.is_reference
    ) <> 1 or
    exists (
      select 1
      from jsonb_to_recordset(p_layouts) as l (is_reference boolean, status text)
      where l.is_reference and l.status <> 'mapped'
    )
  ) then
    raise exception 'A crosswalk with layouts has exactly one reference layout, and it is mapped'
      using errcode = '23514', hint = 'reference_layout_required';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__delete_left_out_layouts(p_crosswalk_id uuid, p_layouts jsonb, p_preserved_layout_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  delete from public.crosswalks__layouts l
  where
    l.crosswalk_id = p_crosswalk_id and
    not (l.id = any (p_preserved_layout_ids)) and
    not exists (
      select 1
      from jsonb_to_recordset(p_layouts) as pl (id uuid)
      where pl.id = l.id
    );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__get_preserved_layout_ids(p_crosswalk_id uuid, p_layouts jsonb, p_unreadable_dataset_ids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(l.id order by l.id), '{}'::uuid[])
  from public.crosswalks__layouts l
  where
    l.crosswalk_id = p_crosswalk_id and
    not exists (
      select 1
      from jsonb_to_recordset(p_layouts) as pl (id uuid)
      where pl.id = l.id
    ) and
    exists (
      select 1
      from public.crosswalks__datasets cd
      where cd.layout_id = l.id and cd.dataset_id = any (p_unreadable_dataset_ids)
    );
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__get_unreadable_dataset_ids(p_crosswalk_id uuid)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(cd.dataset_id order by cd.dataset_id), '{}'::uuid[])
  from public.crosswalks__datasets cd
  where
    cd.crosswalk_id = p_crosswalk_id and
    not public.util__auth_user_can_access_resource (
      'dataset'::public.resource_type,
      cd.dataset_id,
      'viewer'::public.role_level
    );
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__visible_layout_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.id
  from public.workspace_memberships wm
  join public.crosswalks c on c.workspace_id = wm.workspace_id
  join public.crosswalks__layouts l on l.crosswalk_id = c.id
  -- The role is checked once per membership, not once per layout.
  where
    wm.user_id = (select auth.uid ()) and
    public.util__auth_user_meets_min_app_role (
      wm.workspace_id,
      'data_sources'::public.app_type,
      'viewer'::public.role_level
    ) and
    public.crosswalks__can_view_layout (l.id);
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__write_datasets(p_crosswalk_id uuid, p_workspace_id uuid, p_datasets jsonb, p_unreadable_dataset_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  delete from public.crosswalks__datasets cd
  where
    cd.crosswalk_id = p_crosswalk_id and
    not (cd.dataset_id = any (p_unreadable_dataset_ids)) and
    not exists (
      select 1
      from jsonb_to_recordset(p_datasets) as d (dataset_id uuid)
      where d.dataset_id = cd.dataset_id
    ) and
    public.util__auth_user_can_access_resource (
      'dataset'::public.resource_type,
      cd.dataset_id,
      'viewer'::public.role_level
    );

  insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
  select p_workspace_id, p_crosswalk_id, d.dataset_id, d.layout_id
  from jsonb_to_recordset(p_datasets) as d (dataset_id uuid, layout_id uuid)
  on conflict (crosswalk_id, dataset_id) do update
  set layout_id = excluded.layout_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__write_layouts(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb, p_preserved_layout_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Park saved signatures and clear the reference first, so a save that
  -- swaps two signatures, moves the reference, or reuses a dropped layout's
  -- signature never meets a unique index partway through. A kept layout is
  -- never parked: the payload cannot put it back.
  update public.crosswalks__layouts l
  set signature = '~' || l.id::text, is_reference = false
  where
    l.crosswalk_id = p_crosswalk_id and
    not (l.id = any (p_preserved_layout_ids));

  insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
  select
    l.id, p_workspace_id, p_crosswalk_id, l.signature, l.column_names,
    l.is_reference, l.status::public.crosswalks__layout_status
  from jsonb_to_recordset(p_layouts) as l (
    id uuid, signature text, column_names text[], is_reference boolean, status text
  )
  on conflict (id) do update
  set
    signature = excluded.signature,
    column_names = excluded.column_names,
    is_reference = excluded.is_reference,
    status = excluded.status
  where public.crosswalks__layouts.crosswalk_id = excluded.crosswalk_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__write_mappings(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb, p_mappings jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  delete from public.crosswalks__mappings cm
  where
    cm.crosswalk_id = p_crosswalk_id and
    exists (
      select 1
      from jsonb_to_recordset(p_layouts) as pl (id uuid)
      where pl.id = cm.layout_id
    ) and
    not exists (
      select 1
      from jsonb_to_recordset(p_mappings) as m (id uuid, layout_id uuid, column_id uuid)
      where m.id = cm.id and m.layout_id = cm.layout_id and m.column_id = cm.column_id
    );

  insert into public.crosswalks__mappings (
    id, workspace_id, crosswalk_id, layout_id, column_id, fill, status, confidence, reason
  )
  select
    m.id, p_workspace_id, p_crosswalk_id, m.layout_id, m.column_id, m.fill,
    m.status::public.crosswalks__mapping_status, m.confidence,
    m.reason::public.crosswalks__mapping_reason
  from jsonb_to_recordset(p_mappings) as m (
    id uuid, layout_id uuid, column_id uuid, fill jsonb, status text, confidence numeric, reason text
  )
  on conflict (id) do update
  set
    fill = excluded.fill,
    status = excluded.status,
    confidence = excluded.confidence,
    reason = excluded.reason
  where public.crosswalks__mappings.crosswalk_id = excluded.crosswalk_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_crosswalks__count_hidden_layouts(p_crosswalk_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.crosswalks__check_layouts(p_crosswalk_id uuid, p_layouts jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from jsonb_to_recordset(p_layouts) as l (id uuid)
    join public.crosswalks__layouts cl on cl.id = l.id
    where cl.crosswalk_id <> p_crosswalk_id
  ) then
    raise exception 'Every layout must be new or belong to this crosswalk'
      using errcode = '23514', hint = 'item_not_in_crosswalk';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_layouts) as l (signature text)
    group by l.signature
    having count(*) > 1
  ) then
    raise exception 'Two layouts of one crosswalk cannot share a signature'
      using errcode = '23505', hint = 'layout_signatures_not_unique';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_crosswalks__save(p_crosswalk_id uuid, p_settings jsonb, p_columns jsonb, p_layouts jsonb, p_datasets jsonb, p_mappings jsonb)
 RETURNS void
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
end;
$function$
;


  create policy "Dataset viewers can select their crosswalk layouts"
  on "public"."crosswalks__layouts"
  as permissive
  for select
  to authenticated
using ((public.util__auth_user_meets_min_app_role(workspace_id, 'data_sources'::public.app_type, 'viewer'::public.role_level) AND public.crosswalks__can_view_layout(id)));



  create policy "Dataset viewers can select their crosswalk mappings"
  on "public"."crosswalks__mappings"
  as permissive
  for select
  to authenticated
using ((public.util__auth_user_meets_min_app_role(workspace_id, 'data_sources'::public.app_type, 'viewer'::public.role_level) AND (layout_id IN ( SELECT public.crosswalks__visible_layout_ids() AS crosswalks__visible_layout_ids))));




-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.crosswalks__can_view_layout(p_layout_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.crosswalks__can_view_layout(p_layout_id uuid) to "authenticated";
revoke all privileges on function public.crosswalks__check_datasets(p_workspace_id uuid, p_layouts jsonb, p_datasets jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__check_preserved_layout_edits(p_crosswalk_id uuid, p_columns jsonb, p_layouts jsonb, p_preserved_layout_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__check_preserved_layouts(p_crosswalk_id uuid, p_columns jsonb, p_layouts jsonb, p_mappings jsonb, p_preserved_layout_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__check_reference_layout(p_layouts jsonb, p_preserved_layout_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__delete_left_out_layouts(p_crosswalk_id uuid, p_layouts jsonb, p_preserved_layout_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__get_preserved_layout_ids(p_crosswalk_id uuid, p_layouts jsonb, p_unreadable_dataset_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__get_unreadable_dataset_ids(p_crosswalk_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__visible_layout_ids() from public, anon, authenticated, service_role;
grant EXECUTE on function public.crosswalks__visible_layout_ids() to "authenticated";
revoke all privileges on function public.crosswalks__write_datasets(p_crosswalk_id uuid, p_workspace_id uuid, p_datasets jsonb, p_unreadable_dataset_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__write_layouts(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb, p_preserved_layout_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function public.crosswalks__write_mappings(p_crosswalk_id uuid, p_workspace_id uuid, p_layouts jsonb, p_mappings jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_crosswalks__count_hidden_layouts(p_crosswalk_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_crosswalks__count_hidden_layouts(p_crosswalk_id uuid) to "authenticated";
