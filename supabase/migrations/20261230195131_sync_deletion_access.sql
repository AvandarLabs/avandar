drop function if exists "public"."util__auth_user_has_resource_share"(p_resource_type public.resource_type, p_resource_id uuid, p_workspace_id uuid, p_app public.app_type);

  create table "private"."sync_deletion_evidence" (
    "table_id" text not null,
    "row_id" uuid not null,
    "workspace_id" uuid,
    "owner_id" uuid,
    "deleted_at" timestamp with time zone not null default now(),
    "facts" jsonb not null default '{}'::jsonb,
    "previous_writer_ids" uuid[] not null default '{}'::uuid[]
      );


alter table "private"."sync_deletion_evidence" enable row level security;

CREATE INDEX sync_deletion_evidence__owner ON private.sync_deletion_evidence USING btree (owner_id);

CREATE INDEX sync_deletion_evidence__workspace ON private.sync_deletion_evidence USING btree (workspace_id);

CREATE UNIQUE INDEX sync_deletion_evidence_pkey ON private.sync_deletion_evidence USING btree (table_id, row_id);

alter table "private"."sync_deletion_evidence" add constraint "sync_deletion_evidence_pkey" PRIMARY KEY using index "sync_deletion_evidence_pkey";

alter table "private"."sync_deletion_evidence" add constraint "sync_deletion_evidence_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "private"."sync_deletion_evidence" validate constraint "sync_deletion_evidence_owner_id_fkey";

alter table "private"."sync_deletion_evidence" add constraint "sync_deletion_evidence_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "private"."sync_deletion_evidence" validate constraint "sync_deletion_evidence_workspace_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_access__allows(p_user_id uuid, p_table_id text, p_workspace_id uuid, p_owner_id uuid, p_has_datasets boolean, p_is_open boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_rule text := private.sync_access__rule (p_table_id);
  v_is_own boolean := coalesce(p_owner_id = p_user_id, false);
  v_is_member boolean;
begin
  if p_user_id is null or v_rule is null then
    return false;
  end if;

  if v_rule in ('member', 'member_or_owner', 'own_or_member', 'invite', 'job') then
    v_is_member := public.util__is_workspace_member (
      p_workspace_id, p_user_id
    );
  elsif v_rule in ('data_viewer', 'code_list', 'membership', 'layout') then
    v_is_member := private.util__person_meets_min_app_role (
      p_user_id, p_workspace_id, 'data_sources', 'viewer'
    );
  end if;

  return case v_rule
    when 'anyone' then true
    when 'member' then v_is_member
    when 'member_or_owner' then v_is_member or exists (
      select 1
      from public.workspaces w
      where w.id = p_workspace_id and w.owner_id = p_user_id
    )
    when 'own' then v_is_own
    when 'own_or_member' then v_is_own or v_is_member
    when 'invite' then
      (v_is_own and v_is_member) or
      private.util__person_is_settings_admin (p_user_id, p_workspace_id)
    when 'data_editor' then private.util__person_meets_min_app_role (
      p_user_id, p_workspace_id, 'data_sources', 'editor'
    )
    when 'data_viewer' then v_is_member
    when 'resource' then v_is_own or p_is_open
    when 'dataset' then p_is_open
    when 'dataset_row' then p_is_open
    when 'job' then v_is_member and (v_is_own or p_is_open)
    when 'code_list' then v_is_member or p_is_open
    when 'membership' then v_is_member and p_is_open
    when 'layout' then v_is_member and (not p_has_datasets or p_is_open)
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__dataset_allows(p_user_id uuid, p_table_id text, p_facts jsonb)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case
    when private.sync_access__rule (p_table_id) in ('dataset_row', 'job')
      then private.util__person_may_select_resource (
        p_user_id, 'dataset', p_facts
      )
    else private.util__person_resource_role (
      p_user_id, 'dataset', p_facts
    ) is not null
  end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__dataset_ids(p_table_id text, p_row jsonb)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_rule text := private.sync_access__rule (p_table_id);
begin
  if v_rule in ('dataset', 'dataset_row', 'job', 'membership') then
    return array_remove(array[(p_row ->> 'dataset_id')::uuid], null);
  elsif v_rule = 'layout' then
    return array(
      select cd.dataset_id
      from public.crosswalks__datasets cd
      where cd.layout_id = (
        case p_table_id
          when 'crosswalks__layouts' then p_row ->> 'id'
          else p_row ->> 'layout_id'
        end
      )::uuid
    );
  elsif v_rule = 'code_list' then
    return array(
      select distinct b.dataset_id
      from public.dataset_columns__dictionary_bindings b
      where
        b.code_list_id = (p_row ->> 'id')::uuid and
        b.mode = 'convert' and
        b.pinned_pairs is null
    );
  end if;
  return '{}'::uuid[];
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__key_column(p_table_id text)
 RETURNS name
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select a.attname
  from pg_catalog.pg_class c
  inner join pg_catalog.pg_index i on
    i.indrelid = c.oid and
    i.indisprimary and
    i.indnkeyatts = 1
  inner join pg_catalog.pg_attribute a on
    a.attrelid = c.oid and
    a.attnum = i.indkey[0]
  where
    c.relnamespace = 'public'::regnamespace and
    c.relname = p_table_id and
    c.relkind in ('r', 'p') and
    a.atttypid = 'uuid'::regtype;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__may_read(p_user_id uuid, p_table_id text, p_row jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_dataset_ids uuid[] := private.sync_access__dataset_ids (p_table_id, p_row);
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
begin
  return private.sync_access__allows (
    p_user_id,
    p_table_id,
    private.sync_access__workspace_id (p_table_id, p_row),
    private.sync_access__owner_id (p_row),
    cardinality(v_dataset_ids) > 0,
    case
      when v_type is not null then private.util__person_may_select_resource (
        p_user_id,
        v_type,
        private.util__resource_access_facts (v_type, (p_row ->> 'id')::uuid)
      )
      else exists (
        select 1
        from unnest(v_dataset_ids) d (id)
        where private.sync_access__dataset_allows (
          p_user_id,
          p_table_id,
          private.util__resource_access_facts ('dataset', d.id)
        )
      )
    end
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__owner_id(p_row jsonb)
 RETURNS uuid
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(
    p_row ->> 'invited_by',
    p_row ->> 'owner_id',
    p_row ->> 'subscription_owner_id',
    p_row ->> 'author_user_id',
    p_row ->> 'created_by',
    p_row ->> 'user_id'
  )::uuid;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__resource_type(p_table_id text)
 RETURNS public.resource_type
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case p_table_id
    when 'dashboards' then 'dashboard'::public.resource_type
    when 'datasets' then 'dataset'::public.resource_type
    when 'maps' then 'map'::public.resource_type
  end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__rule(p_table_id text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_table_id in (
      'data_catalog_drives', 'data_catalog_facet_counts',
      'data_catalog_listings', 'data_catalog_listings__relation_columns'
    ) then 'anyone'
    when p_table_id in (
      'activity_events', 'attribute_mappings__dataset_column',
      'attribute_mappings__manual_entry', 'comment_gadget_refs',
      'comment_mentions', 'comment_reactions', 'comments',
      'concept_attributes', 'concept_statuses', 'concepts', 'individuals',
      'plugin_content_imports', 'plugin_data_slot_bindings',
      'plugin_installations', 'resource_shares', 'role_group_app_roles',
      'user_group_memberships', 'user_groups', 'workspaces__geocoding_usage'
    ) then 'member'
    when p_table_id = 'role_groups' then 'member_or_owner'
    when p_table_id = 'user_nux_progress' then 'own'
    when p_table_id in (
      'subscriptions', 'user_profiles', 'workspace_memberships', 'workspaces'
    ) then 'own_or_member'
    when p_table_id = 'workspace_invites' then 'invite'
    when p_table_id in ('connections', 'connections__postgres')
      then 'data_editor'
    when p_table_id in (
      'crosswalks', 'crosswalks__columns', 'data_dictionaries',
      'data_dictionaries__entries', 'data_dictionaries__entry_codings'
    ) then 'data_viewer'
    when p_table_id in ('dashboards', 'datasets', 'maps') then 'resource'
    when p_table_id in (
      'dataset_columns', 'dataset_columns__dictionary_bindings',
      'datasets__csv_file', 'datasets__google_sheets', 'datasets__open_data',
      'datasets__pdf_file', 'datasets__postgres_table', 'datasets__virtual',
      'datasets__xlsx_file'
    ) then 'dataset'
    when p_table_id in (
      'datasets__geocoded_addresses', 'datasets__geocoding_bindings'
    ) then 'dataset_row'
    when p_table_id = 'background_jobs' then 'job'
    when p_table_id = 'data_dictionaries__code_lists' then 'code_list'
    when p_table_id = 'crosswalks__datasets' then 'membership'
    when p_table_id in ('crosswalks__layouts', 'crosswalks__mappings')
      then 'layout'
  end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__workspace_id(p_table_id text, p_row jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if p_table_id = 'workspaces' then
    return p_row ->> 'id';
  elsif p_table_id = 'role_group_app_roles' then
    return (
      select rg.workspace_id
      from public.role_groups rg
      where rg.id = (p_row ->> 'role_group_id')::uuid
    );
  elsif p_table_id = 'user_group_memberships' then
    return (
      select ug.workspace_id
      from public.user_groups ug
      where ug.id = (p_row ->> 'user_group_id')::uuid
    );
  end if;
  return p_row ->> 'workspace_id';
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_before_delete(table_id text, row_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  perform private.sync_deletion_evidence__capture (table_id, array[row_id]);
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__allows(p_user_id uuid, p_table_id text, p_row_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_proof private.sync_deletion_evidence;
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
begin
  select e.*
  into v_proof
  from private.sync_deletion_evidence e
  where e.table_id = p_table_id and e.row_id = p_row_id;

  if not found or (
    v_proof.workspace_id is not null and
    not exists (
      select 1
      from public.workspace_memberships wm
      where
        wm.workspace_id = v_proof.workspace_id and
        wm.user_id = p_user_id and
        wm.created_at <= v_proof.deleted_at
    )
  ) then
    return false;
  end if;

  return private.sync_access__allows (
    p_user_id,
    p_table_id,
    v_proof.workspace_id,
    v_proof.owner_id,
    jsonb_array_length(coalesce(v_proof.facts -> 'datasets', '[]'::jsonb)) > 0,
    case
      when v_type is not null then private.util__person_may_select_resource (
        p_user_id,
        v_type,
        private.sync_deletion_evidence__facts_for (
          p_user_id, v_proof.facts -> 'resource', v_proof.deleted_at
        )
      )
      else exists (
        select 1
        from jsonb_array_elements(v_proof.facts -> 'datasets') d
        left join private.sync_deletion_evidence gone on
          gone.table_id = 'datasets' and
          gone.row_id = (d ->> 'id')::uuid
        where
          private.sync_access__dataset_allows (
            p_user_id,
            p_table_id,
            private.sync_deletion_evidence__facts_for (
              p_user_id,
              coalesce(d -> 'facts', gone.facts -> 'resource'),
              v_proof.deleted_at
            )
          ) and
          private.sync_access__dataset_allows (
            p_user_id,
            p_table_id,
            coalesce(
              private.util__resource_access_facts (
                'dataset', (d ->> 'id')::uuid
              ),
              private.sync_deletion_evidence__facts_for (
                p_user_id, gone.facts -> 'resource', gone.deleted_at
              )
            )
          )
      )
    end
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__capture(p_table_id text, p_row_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_key name := private.sync_access__key_column (p_table_id);
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
  v_captured uuid[];
  v_child record;
  v_child_ids uuid[];
begin
  if v_key is null or p_table_id = 'workspaces' or
    private.sync_access__rule (p_table_id) is null then
    return;
  end if;

  -- A record already captured in this transaction is not returned, which ends
  -- the walk where foreign keys form a cycle.
  execute format(
    $query$
      with removed as materialized (
        select
          t.%1$I as id,
          to_jsonb(t) as body,
          private.sync_access__dataset_ids ($1, to_jsonb(t)) as dataset_ids
        from public.%2$I t
        where t.%1$I = any ($2)
      ), deciding as materialized (
        select
          d.id,
          jsonb_build_object('id', d.id) || case
            when exists (
              select 1
              from private.sync_deletion_evidence e
              where
                e.table_id = 'datasets' and
                e.row_id = d.id and
                e.deleted_at = now()
            ) then '{}'::jsonb
            else jsonb_build_object(
              'facts', private.util__resource_access_facts ('dataset', d.id)
            )
          end as dataset
        from (select distinct unnest(dataset_ids) as id from removed) d
      ), captured as (
        insert into private.sync_deletion_evidence as e (
          table_id, row_id, workspace_id, owner_id, deleted_at, facts,
          previous_writer_ids
        )
        select
          $1,
          r.id,
          private.sync_access__workspace_id ($1, r.body),
          private.sync_access__owner_id (r.body),
          now(),
          case
            when $3 is not null then jsonb_build_object(
              'resource', private.util__resource_access_facts ($3, r.id)
            )
            when cardinality(r.dataset_ids) > 0 then jsonb_build_object(
              'datasets', (
                select jsonb_agg(deciding.dataset)
                from deciding
                where deciding.id = any (r.dataset_ids)
              )
            )
            else '{}'::jsonb
          end,
          array(
            select distinct v.previous_user_id
            from public.sync_replaced_versions v
            where
              v.table_id = $1 and
              v.row_id = r.id and
              v.previous_user_id is not null and
              private.sync_access__may_read (v.previous_user_id, $1, r.body)
          )
        from removed r
        on conflict (table_id, row_id) do update
        set
          workspace_id = excluded.workspace_id,
          owner_id = excluded.owner_id,
          deleted_at = excluded.deleted_at,
          facts = excluded.facts,
          previous_writer_ids = excluded.previous_writer_ids
        where e.deleted_at <> excluded.deleted_at
        returning e.row_id
      )
      select array_agg(row_id) from captured
    $query$,
    v_key,
    p_table_id
  )
  into v_captured
  using p_table_id, p_row_ids, v_type;

  if v_captured is null then
    return;
  end if;

  for v_child in
    select
      child.relname as table_id,
      private.sync_access__key_column (child.relname) as key,
      string_agg(
        format('c.%I = p.%I', ca.attname, pa.attname),
        ' and '
      ) as condition
    from pg_catalog.pg_constraint fk
    inner join pg_catalog.pg_class child on child.oid = fk.conrelid
    cross join lateral unnest(fk.conkey, fk.confkey) k (child_no, parent_no)
    inner join pg_catalog.pg_attribute ca on
      ca.attrelid = fk.conrelid and
      ca.attnum = k.child_no
    inner join pg_catalog.pg_attribute pa on
      pa.attrelid = fk.confrelid and
      pa.attnum = k.parent_no
    where
      fk.contype = 'f' and
      fk.confdeltype = 'c' and
      fk.confrelid = format('public.%I', p_table_id)::regclass and
      child.relnamespace = 'public'::regnamespace and
      private.sync_access__rule (child.relname) is not null
    group by fk.oid, child.relname
    order by child.relname, fk.oid
  loop
    if v_child.key is not null then
      execute format(
        'select array_agg(c.%I) from public.%I c inner join public.%I p on %s where p.%I = any ($1)',
        v_child.key, v_child.table_id, p_table_id, v_child.condition, v_key
      )
      into v_child_ids
      using v_captured;
      if v_child_ids is not null then
        perform private.sync_deletion_evidence__capture (
          v_child.table_id, v_child_ids
        );
      end if;
    end if;
  end loop;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__facts_for(p_user_id uuid, p_facts jsonb, p_deleted_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select p_facts || jsonb_build_object('shares', (
    select coalesce(
      jsonb_agg(
        case
          when share ->> 'principal_type' = 'user_group' and not exists (
            select 1
            from public.user_group_memberships ugm
            where
              ugm.user_group_id = (share ->> 'principal_id')::uuid and
              ugm.user_id = p_user_id and
              ugm.created_at <= p_deleted_at
          ) then share || '{"principal_id": null}'::jsonb
          else share
        end
      ),
      '[]'::jsonb
    )
    from jsonb_array_elements(p_facts -> 'shares') share
  ));
$function$
;

CREATE OR REPLACE FUNCTION private.sync_missing_reason(table_id text, row_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stack text;
  v_key name := private.sync_access__key_column (table_id);
  v_exists boolean;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if v_key is null or private.sync_access__rule (table_id) is null then
    return 'unavailable';
  end if;
  execute format(
    'select exists (select 1 from public.%I where %I = $1)', table_id, v_key
  )
  into v_exists
  using row_id;
  if not v_exists and private.sync_deletion_evidence__allows (
    auth.uid (), table_id, row_id
  ) then
    return 'deleted';
  end if;
  return 'unavailable';
end;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_app_role(p_user_id uuid, p_workspace_id uuid, p_app public.app_type)
 RETURNS public.role_level
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select rgar.role
  from public.workspace_memberships wm
  inner join public.role_group_app_roles rgar on
    rgar.role_group_id = wm.role_group_id
  where
    wm.workspace_id = p_workspace_id and
    wm.user_id = p_user_id and
    rgar.app = p_app
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_can_manage_workspace_settings(p_user_id uuid, p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.workspaces w
    where
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  )
  or private.util__person_is_settings_admin (p_user_id, p_workspace_id);
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_is_settings_admin(p_user_id uuid, p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.workspace_memberships wm
    inner join public.role_group_app_roles rgar on
      rgar.role_group_id = wm.role_group_id
    where
      wm.workspace_id = p_workspace_id and
      wm.user_id = p_user_id and
      rgar.app = 'settings' and
      rgar.role = 'admin'
  );
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_may_select_grant(p_user_id uuid, p_resource_type public.resource_type, p_facts jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
begin
  if (p_facts ->> 'owner_id')::uuid = p_user_id or
    private.util__person_can_manage_workspace_settings (
      p_user_id, v_workspace_id
    ) or
    private.util__person_share_rank (p_user_id, p_resource_type, p_facts) > 0
  then
    return true;
  end if;

  if (p_facts ->> 'is_restricted')::boolean then
    return false;
  end if;

  -- A member with neither an app role nor a share has no effective role, so
  -- the viewer-level check has already refused them.
  return coalesce(
    public.util__role_level_rank (
      private.util__person_app_role (
        p_user_id,
        v_workspace_id,
        public.util__resource_type_to_app_type (p_resource_type)
      )
    ), 0
  ) < public.util__role_level_rank ('editor');
end;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_may_select_resource(p_user_id uuid, p_resource_type public.resource_type, p_facts jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
  v_role public.role_level;
begin
  if p_user_id is null or v_workspace_id is null then
    return false;
  end if;

  if (p_facts ->> 'is_public')::boolean then
    return true;
  end if;

  if not public.util__is_workspace_member (v_workspace_id, p_user_id) then
    return false;
  end if;

  v_role := private.util__person_resource_role (
    p_user_id, p_resource_type, p_facts
  );

  if v_role is null then
    return false;
  end if;

  if (p_facts ->> 'is_draft')::boolean and
    v_role = 'viewer' and
    not private.util__person_can_manage_workspace_settings (
      p_user_id, v_workspace_id
    )
  then
    return false;
  end if;

  return private.util__person_may_select_grant (
    p_user_id, p_resource_type, p_facts
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_meets_min_app_role(p_user_id uuid, p_workspace_id uuid, p_app public.app_type, p_min_role public.role_level)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_role public.role_level;
begin
  if p_user_id is null then
    return false;
  end if;

  if exists (
    select 1
    from public.workspaces w
    where
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  ) then
    return true;
  end if;

  v_role := private.util__person_app_role (p_user_id, p_workspace_id, p_app);

  if v_role is null then
    return false;
  end if;

  return public.util__role_level_rank (v_role) >=
    public.util__role_level_rank (p_min_role);
end;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_resource_role(p_user_id uuid, p_resource_type public.resource_type, p_facts jsonb)
 RETURNS public.role_level
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
  v_owner_id uuid := p_facts ->> 'owner_id';
  v_is_restricted boolean := p_facts ->> 'is_restricted';
  v_max_rank int;
begin
  if p_user_id is null or v_workspace_id is null then
    return null;
  end if;

  if v_owner_id = p_user_id then
    return 'admin';
  end if;

  -- Settings Admins are admin on everything in this workspace EXCEPT resources
  -- their owner has kept private (restricted, zero non-owner shares). Mirrors
  -- Google Drive: an org admin cannot read an employee's private document.
  --
  -- Public dashboards are never private however `is_restricted` is set, because
  -- the anon policy already exposes them; excluding them here keeps an admin's
  -- edit rights on a dashboard the whole internet can read.
  --
  -- Repeats the predicate of util__has_non_owner_share over shares already in
  -- scope, because RLS calls this function per row.
  if private.util__person_is_settings_admin (p_user_id, v_workspace_id) and (
    (p_facts ->> 'is_public')::boolean or
    not v_is_restricted or
    exists (
      select 1
      from jsonb_array_elements(p_facts -> 'shares') share
      where
        share ->> 'principal_type' <> 'user' or
        (share ->> 'principal_id')::uuid is distinct from v_owner_id
    )
  ) then
    return 'admin';
  end if;

  -- Shares and app-role grants never apply to users who are not workspace
  -- members (prevents workspace-wide or direct shares from opening rows to
  -- arbitrary authenticated users). Owner and settings-admin paths above
  -- already returned.
  if not public.util__is_workspace_member (v_workspace_id, p_user_id) then
    return null;
  end if;

  v_max_rank := private.util__person_share_rank (
    p_user_id, p_resource_type, p_facts
  );

  if not v_is_restricted then
    v_max_rank := greatest(
      v_max_rank,
      public.util__role_level_rank (
        private.util__person_app_role (
          p_user_id,
          v_workspace_id,
          public.util__resource_type_to_app_type (p_resource_type)
        )
      )
    );
  end if;

  return public.util__rank_to_role_level (v_max_rank);
end;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_share_rank(p_user_id uuid, p_resource_type public.resource_type, p_facts jsonb)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(
    max(public.util__role_level_rank ((share ->> 'role')::public.role_level)),
    0
  )
  from jsonb_array_elements(p_facts -> 'shares') share
  where
    share ->> 'principal_type' = 'workspace' or
    (
      share ->> 'principal_type' = 'user' and
      (share ->> 'principal_id')::uuid = p_user_id
    ) or
    (
      share ->> 'principal_type' = 'user_group' and
      exists (
        select 1
        from public.user_group_memberships ugm
        inner join public.user_groups ug on ug.id = ugm.user_group_id
        where
          ugm.user_group_id = (share ->> 'principal_id')::uuid and
          ugm.user_id = p_user_id and
          ug.workspace_id = (p_facts ->> 'workspace_id')::uuid
      ) and
      (
        not (share ->> 'requires_app_access')::boolean or
        private.util__person_app_role (
          p_user_id,
          (p_facts ->> 'workspace_id')::uuid,
          public.util__resource_type_to_app_type (p_resource_type)
        ) is not null
      )
    );
$function$
;

CREATE OR REPLACE FUNCTION private.util__resource_access_facts(p_resource_type public.resource_type, p_resource_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_facts jsonb;
begin
  if p_resource_type = 'dashboard' then
    select jsonb_build_object(
      'workspace_id', d.workspace_id,
      'owner_id', d.owner_id,
      'is_restricted', coalesce(d.is_restricted, false),
      'is_public', coalesce(d.is_public, false),
      'is_draft', d.visibility = 'draft'
    )
    into v_facts
    from public.dashboards d
    where d.id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    select jsonb_build_object(
      'workspace_id', ds.workspace_id,
      'owner_id', ds.owner_id,
      'is_restricted', coalesce(ds.is_restricted, false),
      'is_public', false,
      'is_draft', false
    )
    into v_facts
    from public.datasets ds
    where ds.id = p_resource_id;
  elsif p_resource_type = 'map' then
    select jsonb_build_object(
      'workspace_id', m.workspace_id,
      'owner_id', m.owner_id,
      'is_restricted', coalesce(m.is_restricted, false),
      'is_public', false,
      'is_draft', false
    )
    into v_facts
    from public.maps m
    where m.id = p_resource_id;
  end if;

  if v_facts is null then
    return null;
  end if;

  return v_facts || jsonb_build_object('shares', (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'principal_type', rs.principal_type,
          'principal_id', rs.principal_id,
          'role', rs.role,
          'requires_app_access', rs.requires_app_access
        )
      ),
      '[]'::jsonb
    )
    from public.resource_shares rs
    where
      rs.resource_type = p_resource_type and
      rs.resource_id = p_resource_id and
      rs.workspace_id = (v_facts ->> 'workspace_id')::uuid
  ));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.maps__auth_user_may_select_grant(p_map_id uuid, p_workspace_id uuid, p_owner_id uuid, p_is_restricted boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.util__person_may_select_grant (
    auth.uid (),
    'map',
    private.util__resource_access_facts ('map', p_map_id) ||
      jsonb_build_object(
        'workspace_id', p_workspace_id,
        'owner_id', p_owner_id,
        'is_restricted', p_is_restricted
      )
  );
$function$
;

CREATE OR REPLACE FUNCTION public.sync_apply(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
 SET default_transaction_isolation TO 'repeatable read'
AS $function$
declare
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_operation uuid;
  v_workspace uuid;
  v_digest text;
  v_claim jsonb;
  v_done boolean;
  v_reason text;
  v_change jsonb;
  v_requirement jsonb;
  v_changes jsonb := '[]';
  v_current jsonb;
  v_data jsonb;
  v_from jsonb;
  v_rows jsonb := '{}';
  v_read jsonb;
  v_table text;
  v_kind text;
  v_key uuid;
  v_pk text;
  v_rel oid;
  v_column record;
  v_field text;
  v_projection text;
  v_read_sql text;
  v_wire_projection text;
  v_columns text;
  v_values text;
  v_assignments text;
  v_upsert_assignments text;
  v_insert_columns text;
  v_insert_values text;
  v_count bigint;
  v_previous uuid;
  v_replay boolean;
  v_strict boolean;
  v_has_workspace boolean;
  v_workspace_required boolean;
  v_children jsonb;
  v_child jsonb;
  v_child_rows jsonb;
  v_child_digest text;
  v_child_changed boolean;
  v_child_snapshots jsonb;
  -- Only receives the empty reply of the deletion hook, whose caller check
  -- requires a direct assignment.
  v_hook_result text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  -- The setting above does not change a transaction that already started.
  if current_setting('transaction_isolation') not in ('repeatable read','serializable') then
    raise exception 'sync_apply requires repeatable read isolation' using errcode='25000';
  end if;
  if p_request is null or jsonb_typeof(p_request)<>'object' or
    jsonb_typeof(p_request->'operationId') is distinct from 'string' or
    (p_request->>'operationId') !~ v_uuid then
    raise exception 'Invalid sync operation' using errcode='22023';
  end if;
  v_operation := (p_request->>'operationId')::uuid;
  if p_request->'contract' is distinct from '1'::jsonb then
    return jsonb_build_object('operationId',v_operation,'status','update_required');
  end if;
  v_digest := encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
  -- Empty search_path, C lc_messages, and direct assignments are required by
  -- the private receipt helpers' explicit public.sync_apply caller checks.
  v_claim := private.sync_receipts__claim(v_operation,v_digest);
  if not (v_claim->>'digestMatches')::boolean then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason','id_reused');
  end if;
  v_replay := not (v_claim->>'claimed')::boolean;
  if v_replay and v_claim->>'status'='refused' then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason',v_claim->>'reason');
  elsif v_replay and v_claim->>'status'<>'accepted' then
    raise exception 'Operation is already in progress in this transaction' using errcode='55000';
  end if;

  begin
    if octet_length(p_request::text)>4194304 then
      raise exception using errcode='AV001',message='oversized_input';
    end if;
    if exists(select 1 from jsonb_object_keys(p_request) k where k not in
      ('contract','operationId','workspaceId','changes','requires')) then
      raise exception using errcode='AV001',message='unknown_field';
    end if;
    if not (p_request ? 'workspaceId') then
      raise exception using errcode='AV001',message='invalid_request';
    end if;
    if p_request->'workspaceId'<>'null'::jsonb and
      (jsonb_typeof(p_request->'workspaceId')<>'string' or p_request->>'workspaceId' !~ v_uuid) then
      raise exception using errcode='AV001',message='invalid_workspace';
    end if;
    v_workspace := (p_request->>'workspaceId')::uuid;
    if jsonb_typeof(p_request->'changes') is distinct from 'array' or
      jsonb_array_length(p_request->'changes') not between 1 and 1000 then
      raise exception using errcode='AV001',message='invalid_changes';
    end if;
    if p_request ? 'requires' and jsonb_typeof(p_request->'requires')<>'array' then
      raise exception using errcode='AV001',message='invalid_request';
    end if;

    -- Catalog validation precedes execution. Every identifier is quoted and
    -- every value is bound through jsonb_populate_record to its real SQL type.
    for v_change in select value from jsonb_array_elements(p_request->'changes') loop
      if jsonb_typeof(v_change)<>'object' then
        raise exception using errcode='AV001',message='invalid_change';
      end if;
      if exists(select 1 from jsonb_object_keys(v_change) k where k not in
        ('table','key','kind','data','from','onlyIfUnchanged','children')) then
        raise exception using errcode='AV001',message='unknown_field';
      end if;
      if not(v_change ?& array['table','key','kind']) then
        raise exception using errcode='AV001',message='invalid_change';
      end if;
      v_table := v_change->>'table';
      v_kind := v_change->>'kind';
      if v_kind is null or v_kind not in ('insert','update','delete','upsert') then
        raise exception using errcode='AV001',message='unsupported_kind';
      end if;
      if jsonb_typeof(v_change->'key')<>'string' or v_change->>'key' !~ v_uuid then
        raise exception using errcode='AV001',message='invalid_key';
      end if;
      v_key := (v_change->>'key')::uuid;
      select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
      join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
      where n.nspname='public' and c.relname=v_table and c.relkind in ('r','p')
        and a.atttypid='uuid'::regtype;
      -- The receipt already proves that these bytes were accepted. Only the
      -- caller's current right to read decides what a replay returns.
      if v_replay then
        if v_rel is not null and has_column_privilege(v_rel,v_pk,'SELECT') then
          v_changes := v_changes || jsonb_build_array(jsonb_build_object('table',v_table,'key',v_key,'pk',v_pk,'rel',v_rel));
        end if;
        continue;
      end if;
      if v_rel is null then raise exception using errcode='AV001',message='unsupported_table'; end if;
      if not has_any_column_privilege(v_rel,'INSERT,UPDATE') and not has_table_privilege(v_rel,'DELETE') then
        raise exception using errcode='AV001',message='table_not_writable';
      end if;
      v_data := coalesce(v_change->'data','{}'::jsonb);
      v_from := coalesce(v_change->'from','{}'::jsonb);
      if jsonb_typeof(v_data)<>'object' or jsonb_typeof(v_from)<>'object' or
        (v_kind in ('insert','update','upsert') and v_data='{}'::jsonb) or
        (v_change ? 'onlyIfUnchanged' and jsonb_typeof(v_change->'onlyIfUnchanged')<>'boolean') then
        raise exception using errcode='AV001',message='invalid_data';
      end if;
      if v_data ? v_pk and (v_data->>v_pk)::uuid is distinct from v_key then
        raise exception using errcode='AV001',message='key_mismatch';
      end if;
      select count(*)>0,coalesce(bool_or(attnotnull),false)
        into v_has_workspace,v_workspace_required
        from pg_catalog.pg_attribute
        where attrelid=v_rel and attname='workspace_id' and not attisdropped;
      if v_workspace_required and v_workspace is null then
        raise exception using errcode='AV001',message='invalid_workspace';
      end if;
      if v_has_workspace and v_workspace is not null then
        if v_kind in ('insert','upsert') and v_data ? 'workspace_id' and v_data->>'workspace_id' is distinct from v_workspace::text then
          raise exception using errcode='AV001',message='workspace_mismatch';
        end if;
        if v_kind in ('insert','upsert') then v_data := v_data || jsonb_build_object('workspace_id',v_workspace); end if;
      end if;
      if v_kind in ('insert','upsert') then v_data := v_data || jsonb_build_object(v_pk,v_key); end if;
      for v_field in select jsonb_object_keys(v_data || v_from) loop
        select a.attnum,a.atttypid,a.attgenerated,a.attidentity into v_column
          from pg_catalog.pg_attribute a where a.attrelid=v_rel and a.attname=v_field and a.attnum>0 and not a.attisdropped;
        if not found or not has_column_privilege(v_rel,v_field,'SELECT') then
          raise exception using errcode='AV001',message='unknown_field';
        end if;
        if v_data ? v_field and (v_column.attgenerated<>'' or v_column.attidentity='a' or
          (v_kind='insert' and not has_column_privilege(v_rel,v_field,'INSERT')) or
          (v_kind='update' and not has_column_privilege(v_rel,v_field,'UPDATE'))) then
          raise exception using errcode='AV001',message='unknown_field';
        end if;
        if v_data ? v_field and v_column.atttypid in ('text'::regtype,'varchar'::regtype,'uuid'::regtype,'timestamptz'::regtype,'timestamp'::regtype,'date'::regtype)
          and jsonb_typeof(v_data->v_field) not in ('string','null') then
          raise exception using errcode='AV001',message='invalid_data';
        end if;
        if v_data ? v_field and v_data->v_field<>'null'::jsonb and v_column.atttypid in ('timestamptz'::regtype,'timestamp'::regtype,'date'::regtype) and
          (not isfinite((v_data->>v_field)::timestamptz) or (v_data->>v_field)::timestamptz<'0001-01-01 UTC'::timestamptz or (v_data->>v_field)::timestamptz>='10000-01-01 UTC'::timestamptz) then
          raise exception using errcode='AV001',message='invalid_data';
        end if;
      end loop;
      if v_kind='update' and v_workspace is not null and v_data ? 'workspace_id'
         and (v_data->>'workspace_id')::uuid is distinct from v_workspace then
        raise exception using errcode='AV001',message='workspace_mismatch';
      end if;
      if exists(select 1 from jsonb_array_elements(v_changes) c where c->>'table'=v_table and c->>'key'=v_key::text) then
        raise exception using errcode='AV001',message='duplicate_key';
      end if;
      v_changes := v_changes || jsonb_build_array(v_change || jsonb_build_object('key',v_key,'data',v_data,'pk',v_pk,'rel',v_rel,'hasWorkspace',v_has_workspace));
    end loop;

    -- Serialize apply requests in canonical table/key order, including
    -- absent keys. Ordinary writes do not take these advisory locks. A row
    -- that changed after this transaction's snapshot raises 40001 here.
    if not v_replay then
      for v_requirement in
        select value from jsonb_array_elements(v_changes || coalesce(p_request->'requires','[]'))
        order by value->>'table' collate "C",value->>'key' collate "C"
      loop
        perform pg_advisory_xact_lock(hashtextextended((v_requirement->>'table')||':'||(v_requirement->>'key'),0));
        select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
        join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
        where n.nspname='public' and c.relname=v_requirement->>'table'
          and c.relkind in ('r','p') and a.atttypid='uuid'::regtype;
        if v_rel is not null and has_any_column_privilege(v_rel,'UPDATE') then
          execute format('select %I from public.%I where %I=$1 for update',v_pk,v_requirement->>'table',v_pk)
            using (v_requirement->>'key')::uuid;
        end if;
      end loop;
      for v_requirement in select value from jsonb_array_elements(coalesce(p_request->'requires','[]')) loop
        if jsonb_typeof(v_requirement)<>'object' or
          exists(select 1 from jsonb_object_keys(v_requirement) k where k not in ('table','key','from')) or
          jsonb_typeof(v_requirement->'key') is distinct from 'string' or v_requirement->>'key' !~ v_uuid then
          raise exception using errcode='AV001',message='invalid_requirement';
        end if;
        v_table := v_requirement->>'table';
        v_key := (v_requirement->>'key')::uuid;
        select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
        join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
        where n.nspname='public' and c.relname=v_table and c.relkind in ('r','p') and a.atttypid='uuid'::regtype;
        if v_rel is null or jsonb_typeof(v_requirement->'from') is distinct from 'object' then
          raise exception using errcode='AV001',message='invalid_requirement';
        end if;
        if v_requirement->'from'='{}'::jsonb or exists(
          select 1 from jsonb_object_keys(v_requirement->'from') k where not exists(
            select 1 from pg_catalog.pg_attribute a where a.attrelid=v_rel and a.attname=k
              and a.attnum>0 and not a.attisdropped and has_column_privilege(v_rel,a.attnum,'SELECT')
          )) then raise exception using errcode='AV001',message='invalid_requirement'; end if;
        select string_agg(format('%I',key),',') into v_projection from jsonb_object_keys(v_requirement->'from') key;
        execute format('select to_jsonb(r) from (select %s from public.%I where %I=$1) r',v_projection,v_table,v_pk)
          into v_current using v_key;
        execute format('select to_jsonb(r) from (select %s from jsonb_populate_record(null::public.%I,$1)) r',v_projection,v_table)
          into v_from using v_requirement->'from';
        if v_current is null or v_current<>v_from then raise exception using errcode='AV001',message='changed'; end if;
      end loop;
    end if;

    for v_change in select value from jsonb_array_elements(v_changes) where not v_replay loop
      v_table := v_change->>'table'; v_key := (v_change->>'key')::uuid;
      v_pk := v_change->>'pk'; v_rel := (v_change->>'rel')::oid;
      v_kind := v_change->>'kind'; v_data := v_change->'data';
      select string_agg(format('t.%I',attname),',' order by attnum) into v_projection
        from pg_catalog.pg_attribute where attrelid=v_rel and attnum>0 and not attisdropped
          and has_column_privilege(v_rel,attnum,'SELECT');
      v_current := null;
      -- The ordered pass already locked all rows the caller can update.
      -- FOR UPDATE applies UPDATE policies as well as SELECT and would hide
      -- rows the caller can read and delete but cannot update.
      v_read_sql := format('select to_jsonb(r) from (select %s from public.%I as t where %I=$1 %s) r',
        v_projection,v_table,v_pk,
        case when (v_change->>'hasWorkspace')::boolean and v_workspace is not null then 'and workspace_id=$2' else '' end);
      execute v_read_sql into v_current using v_key,v_workspace;
      if v_kind='upsert' then
        v_kind := case when v_current is null then 'insert' else 'update' end;
        if v_kind='update' then v_data := v_data-v_pk; end if;
      end if;
      if v_kind in ('update','delete') and v_current is null then
        v_reason := 'unavailable';
        if to_regprocedure('private.sync_missing_reason(text,uuid)') is not null then
          v_reason := private.sync_missing_reason(v_table,v_key);
        end if;
        raise exception using errcode='AV001',message=case when v_reason='deleted' then 'deleted' else 'unavailable' end;
      end if;
      if v_kind='insert' and v_current is not null then raise exception using errcode='AV001',message='conflict'; end if;
      v_from := coalesce(v_change->'from','{}'::jsonb);
      if v_from<>'{}'::jsonb then
        select string_agg(format('%I',key),',') into v_columns from jsonb_object_keys(v_from) key;
        execute format('select to_jsonb(r) from (select %s from jsonb_populate_record(null::public.%I,$1)) r',v_columns,v_table) into v_from using v_from;
      end if;
      v_strict := coalesce((v_change->>'onlyIfUnchanged')::boolean,false);
      if v_strict and (v_from='{}'::jsonb or v_current is distinct from v_from) then
        raise exception using errcode='AV001',message='changed';
      end if;
      v_child_changed := false;
      v_child_snapshots := '{}'::jsonb;
      v_children := coalesce(v_change->'children','[]'::jsonb);
      if jsonb_typeof(v_children)<>'array' then raise exception using errcode='AV001',message='invalid_children'; end if;
      for v_child in select value from jsonb_array_elements(v_children) loop
        if jsonb_typeof(v_child)<>'object' or not v_child ?& array['table','column','digest']
          or v_child-array['table','column','digest']<>'{}'::jsonb
          or jsonb_typeof(v_child->'digest')<>'string'
          or v_child->>'digest' !~ '^[a-f0-9]{64}$'
          or v_child_snapshots ? (v_child->>'table') then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        if not exists(select 1 from pg_catalog.pg_constraint c
          join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
          join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace n on n.oid=t.relnamespace
          where c.contype='f' and c.confrelid=v_rel and array_length(c.conkey,1)=1
            and n.nspname='public' and t.relname=v_child->>'table' and a.attname=v_child->>'column') then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        -- Locks can be narrower than reads when the child has different
        -- update and select policies. Compare the caller's full read. The
        -- cascade raises 40001 for any child that changed or arrived later.
        if has_any_column_privilege(format('public.%I',v_child->>'table'),'UPDATE') then
          execute format('select 1 from public.%I where %I=$1 order by ctid for update',
            v_child->>'table',v_child->>'column') using v_key;
        end if;
        execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text collate "C"),''[]''::jsonb)
                        from public.%I r where %I=$1',v_child->>'table',v_child->>'column')
          into v_child_rows using v_key;
        v_child_snapshots := v_child_snapshots || jsonb_build_object(v_child->>'table',v_child_rows);
        v_child_digest := encode(sha256(convert_to(v_child_rows::text,'UTF8')),'hex');
        if v_child->>'digest' is distinct from v_child_digest then
          v_child_changed := true;
          if v_strict then raise exception using errcode='AV001',message='changed'; end if;
        end if;
      end loop;
      if v_kind='delete' then
        if not has_table_privilege(v_rel,'DELETE') then
          raise exception using errcode='AV001',message='forbidden';
        end if;
        select k into v_field from jsonb_object_keys(v_from) k
        where v_current->k is distinct from v_from->k order by k collate "C" limit 1;
        if v_child_changed or v_field is not null then
          -- A conflict on any part keeps the parent and all of its children
          -- together, including children whose own digest still matched.
          for v_child in select value from jsonb_array_elements(v_children) loop
            v_done := private.sync_replaced_versions__record(
              v_workspace,v_table,v_key,'children:'||(v_child->>'table'),
              v_child_snapshots->(v_child->>'table'),null,v_operation);
          end loop;
          v_previous := private.sync_last_writers__get(v_table,v_key,coalesce(v_field,v_pk));
          v_done := private.sync_replaced_versions__record(v_workspace,v_table,v_key,'$row',v_current,v_previous,v_operation);
        end if;
        if to_regprocedure('private.sync_before_delete(text,uuid)') is not null then
          v_hook_result := private.sync_before_delete(v_table,v_key);
        end if;
        -- A caller may delete rows that FOR UPDATE cannot lock. The snapshot
        -- protects those from other writers. This predicate refuses a row that
        -- a deletion hook changed. Compare only columns the caller can read.
        execute format('delete from public.%I as t where %I=$1
          and (select to_jsonb(r) from (select %s) r)=$2',
          v_table,v_pk,v_projection) using v_key,v_current;
        get diagnostics v_count=row_count;
      else
        v_columns := ''; v_values := ''; v_assignments := ''; v_upsert_assignments := '';
        for v_field in select k from jsonb_object_keys(v_data) k order by k collate "C" loop
          if not has_column_privilege(v_rel,v_field,upper(v_kind)) then
            raise exception using errcode='AV001',message='forbidden';
          end if;
          v_columns := concat_ws(',',nullif(v_columns,''),format('%I',v_field));
          v_values := concat_ws(',',nullif(v_values,''),format('r.%I',v_field));
          v_assignments := concat_ws(',',nullif(v_assignments,''),format('%I=r.%I',v_field,v_field));
          if v_field<>v_pk then
            v_upsert_assignments := concat_ws(',',nullif(v_upsert_assignments,''),format('%I=excluded.%I',v_field,v_field));
          end if;
        end loop;
        if v_change->>'kind'='upsert' then
          select string_agg(format('%I',k),',' order by k collate "C"),
            string_agg(format('r.%I',k),',' order by k collate "C")
            into v_insert_columns,v_insert_values from jsonb_object_keys(v_change->'data') k;
          -- Only update the row observed while computing replacement values.
          -- The key can belong to a row the caller cannot read or one in
          -- another workspace. Then the observed row is null and nothing
          -- matches, so the conflict action changes nothing.
          execute format('insert into public.%I as t (%s)
            select %s from jsonb_populate_record(null::public.%I,$1) r
            on conflict(%I) do update set %s
            where (select to_jsonb(r) from (select %s) r)=$3 %s',
            v_table,v_insert_columns,v_insert_values,v_table,v_pk,
            coalesce(nullif(v_upsert_assignments,''),format('%I=excluded.%I',v_pk,v_pk)),
            v_projection,
            case when (v_change->>'hasWorkspace')::boolean and v_workspace is not null
              then 'and t.workspace_id=$2' else '' end)
          using v_change->'data',v_workspace,v_current;
        elsif v_kind='insert' then
          execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1) r',v_table,v_columns,v_values,v_table) using v_data;
        else
          execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I,$1) r where t.%I=$2',v_table,v_assignments,v_table,v_pk) using v_data,v_key;
        end if;
        get diagnostics v_count=row_count;
      end if;
      if v_count<>1 then raise exception using errcode='AV001',message='unavailable'; end if;
      if v_kind<>'delete' then
        -- A trigger can keep the stored value, for example the time of a first
        -- review. Only a value that really changed has a new writer, and only
        -- that value was replaced.
        execute v_read_sql into v_read using v_key,v_workspace;
        for v_field in select k from jsonb_object_keys(v_data) k order by k collate "C" loop
          if v_kind='insert' or v_read->v_field is distinct from v_current->v_field then
            v_previous := private.sync_last_writers__record(v_table,v_key,v_field,v_operation);
            if v_kind='update' and v_from ? v_field and v_current->v_field is distinct from v_from->v_field then
              v_done := private.sync_replaced_versions__record(v_workspace,v_table,v_key,v_field,v_current->v_field,v_previous,v_operation);
            end if;
          end if;
        end loop;
      end if;
    end loop;
    -- Deferred FK, uniqueness and constraint triggers must fail inside the
    -- write subtransaction, before an accepted receipt can become durable.
    if not v_replay then set constraints all immediate; end if;

    -- Both first delivery and replay return the final state. A later change
    -- or a deferred trigger may have rewritten or hidden an earlier row.
    for v_change in select value from jsonb_array_elements(v_changes) loop
      v_table := v_change->>'table'; v_key := (v_change->>'key')::uuid;
      v_pk := v_change->>'pk'; v_rel := (v_change->>'rel')::oid;
      select string_agg(case when atttypid in ('int8'::regtype,'numeric'::regtype)
          then format('%I::text as %I',attname,attname) else format('%I',attname) end,',' order by attnum)
        into v_wire_projection from pg_catalog.pg_attribute
        where attrelid=v_rel and attnum>0 and not attisdropped
          and has_column_privilege(v_rel,attnum,'SELECT');
      execute format('select to_jsonb(r) from (select %s from public.%I where %I=$1) r',v_wire_projection,v_table,v_pk) into v_read using v_key;
      v_rows := jsonb_set(v_rows,array[v_table],coalesce(v_rows->v_table,'[]'::jsonb)||case when v_read is null then '[]'::jsonb else jsonb_build_array(v_read) end);
    end loop;
  exception
    when sqlstate 'AV001' then get stacked diagnostics v_reason=message_text;
    when insufficient_privilege then v_reason := 'forbidden';
    when unique_violation then v_reason := 'conflict';
    when foreign_key_violation then v_reason := 'invalid_reference';
    when check_violation or raise_exception then v_reason := 'constraint_violation';
    when not_null_violation or invalid_parameter_value or invalid_text_representation or numeric_value_out_of_range
      or invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value
      or string_data_right_truncation or string_data_length_mismatch then v_reason := 'invalid_data';
  end;
  if v_replay then
    return jsonb_build_object('operationId',v_operation,'status','accepted','rows',case when v_reason is null then v_rows else '{}'::jsonb end);
  end if;
  v_done := private.sync_receipts__settle(v_operation,v_digest,case when v_reason is null then 'accepted' else 'refused' end,v_reason);
  if v_reason is not null then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason',v_reason);
  end if;
  return jsonb_build_object('operationId',v_operation,'status','accepted','rows',v_rows);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_may_select_dashboard(p_dashboard_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.util__person_may_select_resource (
    auth.uid (),
    'dashboard',
    private.util__resource_access_facts ('dashboard', p_dashboard_id)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_may_select_dataset(p_dataset_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.util__person_may_select_resource (
    auth.uid (),
    'dataset',
    private.util__resource_access_facts ('dataset', p_dataset_id)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_meets_min_app_role(p_workspace_id uuid, p_app public.app_type, p_min_role public.role_level)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.util__person_meets_min_app_role (
    auth.uid (), p_workspace_id, p_app, p_min_role
  );
$function$
;

CREATE OR REPLACE FUNCTION public.util__can_manage_workspace_settings(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.util__person_can_manage_workspace_settings (
    auth.uid (), p_workspace_id
  );
$function$
;

CREATE OR REPLACE FUNCTION public.util__get_auth_user_app_role(p_workspace_id uuid, p_app public.app_type)
 RETURNS public.role_level
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.util__person_app_role (auth.uid (), p_workspace_id, p_app);
$function$
;

CREATE OR REPLACE FUNCTION public.util__is_settings_admin(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.util__person_is_settings_admin (auth.uid (), p_workspace_id);
$function$
;

CREATE OR REPLACE FUNCTION public.util__resource_effective_role(p_resource_type public.resource_type, p_resource_id uuid)
 RETURNS public.role_level
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.util__person_resource_role (
    auth.uid (),
    p_resource_type,
    private.util__resource_access_facts (p_resource_type, p_resource_id)
  );
$function$
;



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_access__allows(p_user_id uuid, p_table_id text, p_workspace_id uuid, p_owner_id uuid, p_has_datasets boolean, p_is_open boolean) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__dataset_allows(p_user_id uuid, p_table_id text, p_facts jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__dataset_ids(p_table_id text, p_row jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__key_column(p_table_id text) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__may_read(p_user_id uuid, p_table_id text, p_row jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__owner_id(p_row jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__resource_type(p_table_id text) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__rule(p_table_id text) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_access__workspace_id(p_table_id text, p_row jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_before_delete(table_id text, row_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_before_delete(table_id text, row_id uuid) to "authenticated";
revoke all privileges on function private.sync_deletion_evidence__allows(p_user_id uuid, p_table_id text, p_row_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__capture(p_table_id text, p_row_ids uuid[]) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__facts_for(p_user_id uuid, p_facts jsonb, p_deleted_at timestamp with time zone) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_missing_reason(table_id text, row_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_missing_reason(table_id text, row_id uuid) to "authenticated";
revoke all privileges on function private.util__person_app_role(p_user_id uuid, p_workspace_id uuid, p_app app_type) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_can_manage_workspace_settings(p_user_id uuid, p_workspace_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_is_settings_admin(p_user_id uuid, p_workspace_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_may_select_grant(p_user_id uuid, p_resource_type resource_type, p_facts jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_may_select_resource(p_user_id uuid, p_resource_type resource_type, p_facts jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_meets_min_app_role(p_user_id uuid, p_workspace_id uuid, p_app app_type, p_min_role role_level) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_resource_role(p_user_id uuid, p_resource_type resource_type, p_facts jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_share_rank(p_user_id uuid, p_resource_type resource_type, p_facts jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__resource_access_facts(p_resource_type resource_type, p_resource_id uuid) from public, anon, authenticated, service_role;
