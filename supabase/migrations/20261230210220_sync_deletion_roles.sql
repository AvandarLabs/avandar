drop function if exists "private"."sync_access__allows"(p_user_id uuid, p_table_id text, p_workspace_id uuid, p_owner_id uuid, p_has_datasets boolean, p_is_open boolean);

drop function if exists "private"."util__person_app_role"(p_user_id uuid, p_workspace_id uuid, p_app public.app_type);

drop function if exists "private"."util__person_can_manage_workspace_settings"(p_user_id uuid, p_workspace_id uuid);

drop function if exists "private"."util__person_is_settings_admin"(p_user_id uuid, p_workspace_id uuid);

drop function if exists "private"."util__person_meets_min_app_role"(p_user_id uuid, p_workspace_id uuid, p_app public.app_type, p_min_role public.role_level);

  create table "private"."sync_deletion_roles" (
    "workspace_id" uuid not null,
    "deleted_at" timestamp with time zone not null default now(),
    "workspace_owner_id" uuid,
    "app_roles" jsonb not null
      );


alter table "private"."sync_deletion_roles" enable row level security;

CREATE INDEX sync_deletion_roles__workspace_owner ON private.sync_deletion_roles USING btree (workspace_owner_id);

CREATE UNIQUE INDEX sync_deletion_roles_pkey ON private.sync_deletion_roles USING btree (workspace_id, deleted_at);

alter table "private"."sync_deletion_roles" add constraint "sync_deletion_roles_pkey" PRIMARY KEY using index "sync_deletion_roles_pkey";

alter table "private"."sync_deletion_roles" add constraint "sync_deletion_roles_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "private"."sync_deletion_roles" validate constraint "sync_deletion_roles_workspace_id_fkey";

alter table "private"."sync_deletion_roles" add constraint "sync_deletion_roles_workspace_owner_id_fkey" FOREIGN KEY (workspace_owner_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE SET NULL not valid;

alter table "private"."sync_deletion_roles" validate constraint "sync_deletion_roles_workspace_owner_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_access__allows(p_user_id uuid, p_table_id text, p_workspace_id uuid, p_owner_id uuid, p_has_datasets boolean, p_is_open boolean, p_past jsonb DEFAULT NULL::jsonb)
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
      p_user_id, p_workspace_id, 'data_sources', 'viewer', p_past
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
      private.util__person_is_settings_admin (
        p_user_id, p_workspace_id, p_past
      )
    when 'data_editor' then private.util__person_meets_min_app_role (
      p_user_id, p_workspace_id, 'data_sources', 'editor', p_past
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

CREATE OR REPLACE FUNCTION private.util__person_app_role(p_user_id uuid, p_workspace_id uuid, p_app public.app_type, p_past jsonb DEFAULT NULL::jsonb)
 RETURNS public.role_level
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select (p_past -> 'app_roles' ->> p_app::text)::public.role_level
  where p_past is not null
  union all
  select rgar.role
  from public.workspace_memberships wm
  inner join public.role_group_app_roles rgar on
    rgar.role_group_id = wm.role_group_id
  where
    p_past is null and
    wm.workspace_id = p_workspace_id and
    wm.user_id = p_user_id and
    rgar.app = p_app
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_can_manage_workspace_settings(p_user_id uuid, p_workspace_id uuid, p_past jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.workspaces w
    where
      p_past is null and
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  )
  or coalesce((p_past ->> 'is_owner')::boolean, false)
  or private.util__person_is_settings_admin (
    p_user_id, p_workspace_id, p_past
  );
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_is_settings_admin(p_user_id uuid, p_workspace_id uuid, p_past jsonb DEFAULT NULL::jsonb)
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
      p_past is null and
      wm.workspace_id = p_workspace_id and
      wm.user_id = p_user_id and
      rgar.app = 'settings' and
      rgar.role = 'admin'
  ) or coalesce(p_past #>> '{app_roles,settings}' = 'admin', false);
$function$
;

CREATE OR REPLACE FUNCTION private.util__person_meets_min_app_role(p_user_id uuid, p_workspace_id uuid, p_app public.app_type, p_min_role public.role_level, p_past jsonb DEFAULT NULL::jsonb)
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

  if (p_past ->> 'is_owner')::boolean or exists (
    select 1
    from public.workspaces w
    where
      p_past is null and
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  ) then
    return true;
  end if;

  v_role := private.util__person_app_role (
    p_user_id, p_workspace_id, p_app, p_past
  );

  if v_role is null then
    return false;
  end if;

  return public.util__role_level_rank (v_role) >=
    public.util__role_level_rank (p_min_role);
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
  v_past jsonb := '{"past": {}}';
  v_facts jsonb;
  v_has_datasets boolean;
  v_was_open boolean;
  v_is_open boolean;
begin
  select e.*
  into v_proof
  from private.sync_deletion_evidence e
  where e.table_id = p_table_id and e.row_id = p_row_id;

  if not found then
    return false;
  end if;

  if v_proof.workspace_id is not null then
    select jsonb_build_object('past', jsonb_build_object(
      'is_owner', r.workspace_owner_id = p_user_id,
      'app_roles', case when wm.updated_at < v_proof.deleted_at
        then r.app_roles -> wm.role_group_id::text
      end
    ))
    into v_past
    from public.workspace_memberships wm
    left join private.sync_deletion_roles r on
      r.workspace_id = wm.workspace_id and
      r.deleted_at = v_proof.deleted_at
    where
      wm.workspace_id = v_proof.workspace_id and
      wm.user_id = p_user_id and
      wm.created_at <= v_proof.deleted_at;

    if not found then
      return false;
    end if;
  end if;

  if v_type is not null then
    v_facts := private.sync_deletion_evidence__facts_for (
      p_user_id, v_proof.facts -> 'resource', v_proof.deleted_at
    );
    v_was_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts || v_past
    );
    v_is_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts
    );
  else
    select
      count(*) > 0,
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_table_id, private.sync_deletion_evidence__facts_for (
          p_user_id,
          coalesce(d -> 'facts', gone.facts -> 'resource'),
          v_proof.deleted_at
        ) || v_past
      )), false),
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_table_id, coalesce(
          private.util__resource_access_facts ('dataset', (d ->> 'id')::uuid),
          private.sync_deletion_evidence__facts_for (
            p_user_id, gone.facts -> 'resource', gone.deleted_at
          )
        )
      )), false)
    into v_has_datasets, v_was_open, v_is_open
    from jsonb_array_elements(v_proof.facts -> 'datasets') d
    left join private.sync_deletion_evidence gone on
      gone.table_id = 'datasets' and
      gone.row_id = (d ->> 'id')::uuid;
  end if;

  return private.sync_access__allows (
    p_user_id, p_table_id, v_proof.workspace_id, v_proof.owner_id,
    v_has_datasets, v_was_open, v_past -> 'past'
  ) and private.sync_access__allows (
    p_user_id, p_table_id, v_proof.workspace_id, v_proof.owner_id,
    v_has_datasets, v_is_open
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
  v_workspace_ids uuid[];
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
        returning e.row_id, e.workspace_id
      )
      select array_agg(row_id), array_agg(distinct workspace_id) from captured
    $query$,
    v_key,
    p_table_id
  )
  into v_captured, v_workspace_ids
  using p_table_id, p_row_ids, v_type;

  if v_captured is null then
    return;
  end if;

  insert into private.sync_deletion_roles (
    workspace_id, workspace_owner_id, app_roles
  )
  select w.id, w.owner_id, (
    select coalesce(jsonb_object_agg(g.id, g.roles), '{}'::jsonb)
    from (
      select rg.id, jsonb_object_agg(a.app, a.role) as roles
      from public.role_groups rg
      inner join public.role_group_app_roles a on a.role_group_id = rg.id
      where rg.workspace_id = w.id
      group by rg.id
    ) g
  )
  from public.workspaces w
  where w.id = any (v_workspace_ids)
  on conflict (workspace_id, deleted_at) do nothing;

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
      p_user_id, v_workspace_id, p_facts -> 'past'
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
        public.util__resource_type_to_app_type (p_resource_type),
        p_facts -> 'past'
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
      p_user_id, v_workspace_id, p_facts -> 'past'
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
  if private.util__person_is_settings_admin (
    p_user_id, v_workspace_id, p_facts -> 'past'
  ) and (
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
          public.util__resource_type_to_app_type (p_resource_type),
          p_facts -> 'past'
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
          public.util__resource_type_to_app_type (p_resource_type),
          p_facts -> 'past'
        ) is not null
      )
    );
$function$
;



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_access__allows(p_user_id uuid, p_table_id text, p_workspace_id uuid, p_owner_id uuid, p_has_datasets boolean, p_is_open boolean, p_past jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_app_role(p_user_id uuid, p_workspace_id uuid, p_app app_type, p_past jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_can_manage_workspace_settings(p_user_id uuid, p_workspace_id uuid, p_past jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_is_settings_admin(p_user_id uuid, p_workspace_id uuid, p_past jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.util__person_meets_min_app_role(p_user_id uuid, p_workspace_id uuid, p_app app_type, p_min_role role_level, p_past jsonb) from public, anon, authenticated, service_role;
