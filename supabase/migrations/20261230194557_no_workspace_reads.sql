drop policy "User can SELECT activity_events in their workspace" on "public"."activity_events";

drop policy "
  User can SELECT attribute_mappings__dataset_column
" on "public"."attribute_mappings__dataset_column";

drop policy "
  User can SELECT attribute_mappings__manual_entry
" on "public"."attribute_mappings__manual_entry";

drop policy "User can SELECT comment_gadget_refs in their workspace" on "public"."comment_gadget_refs";

drop policy "User can SELECT comment_mentions in their workspace" on "public"."comment_mentions";

drop policy "User can SELECT comment_reactions in their workspace" on "public"."comment_reactions";

drop policy "Author can UPDATE their own live comments" on "public"."comments";

drop policy "User can INSERT their own comments in their workspace" on "public"."comments";

drop policy "User can SELECT comments in their workspace" on "public"."comments";

drop policy "
  User can SELECT concept_attributes
" on "public"."concept_attributes";

drop policy "User can SELECT concept_statuses in their workspace" on "public"."concept_statuses";

drop policy "User can SELECT concepts" on "public"."concepts";

drop policy "User can SELECT individuals in their workspace" on "public"."individuals";

drop policy "Members can SELECT plugin content imports" on "public"."plugin_content_imports";

drop policy "Members can SELECT plugin data slot bindings" on "public"."plugin_data_slot_bindings";

drop policy "Members can SELECT plugin installations" on "public"."plugin_installations";

drop policy "Members can select resource_shares in their workspaces" on "public"."resource_shares";

drop policy "Members can select role_group_app_roles" on "public"."role_group_app_roles";

drop policy "Members can select role_groups in their workspaces" on "public"."role_groups";

drop policy "User can select subscriptions they own or for their workspace" on "public"."subscriptions";

drop policy "Members can select user_group_memberships" on "public"."user_group_memberships";

drop policy "Members can select user_groups in their workspaces" on "public"."user_groups";

drop policy "
  User can DELETE invites they sent in their workspace
" on "public"."workspace_invites";

drop policy "
  User can INSERT invites they sent to their workspace
" on "public"."workspace_invites";

drop policy "
  User can UPDATE invites they sent in their workspace
" on "public"."workspace_invites";

drop policy "User can select invites they sent from their workspace" on "public"."workspace_invites";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_gadgets__search(p_workspace_id uuid, p_query text, p_limit integer DEFAULT 20)
 RETURNS TABLE(gadget_type public.gadget_type, gadget_id uuid, sub_id text, label text, sub_label text, has_limited_audience boolean, updated_at timestamp with time zone, rank real)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET "pg_trgm.word_similarity_threshold" TO '0.3'
AS $function$
  with
    params as (
      select
        -- Null when the caller is not a member, which empties every branch.
        case
          when p_workspace_id = any (array(select unnest(public.util__get_auth_user_workspaces ())))
            then p_workspace_id
        end as workspace_id,
        lower(nullif(btrim(p_query), '')) as q,
        least(greatest(coalesce(p_limit, 20), 1), 100) as row_limit
    ),
    visible_dashboards as materialized (
      select
        d.id,
        d.name,
        d.config,
        d.updated_at,
        d.is_restricted or d.visibility = 'draft' as has_limited_audience
      from public.dashboards d
      where d.workspace_id = (select workspace_id from params)
    ),
    candidates as (
      select 'dashboard'::public.gadget_type as gadget_type, d.id as gadget_id, null::text as sub_id,
        d.name as label, null::text as sub_label, d.has_limited_audience, d.updated_at
      from visible_dashboards d
      union all
      select 'dashboard_tile', d.id, tiles.block_id, tiles.prompt, d.name, d.has_limited_audience, d.updated_at
      from visible_dashboards d
      -- `strict`, because lax `.**` yields every block inside an array twice.
      -- Saved configs are snake-cased, so the prompt is under `nl_query`.
      -- `nlQuery` covers a config written before that.
      cross join lateral (
        select
          node -> 'props' ->> 'id' as block_id,
          coalesce(
            node -> 'props' -> 'nl_query' ->> 'prompt',
            node -> 'props' -> 'nlQuery' ->> 'prompt'
          ) as prompt
        from jsonb_path_query(d.config, 'strict $.** ? (@.type == "DataViz")') as node
      ) as tiles
      where coalesce(btrim(tiles.prompt), '') <> ''
        and nullif(tiles.block_id, '') is not null
      union all
      select 'dataset', ds.id, null, ds.name, null, ds.is_restricted, ds.updated_at
      from public.datasets ds
      where ds.workspace_id = (select workspace_id from params)
      union all
      select 'map', m.id, null, m.name, null, m.is_restricted, m.updated_at
      from public.maps m
      where m.workspace_id = (select workspace_id from params)
      union all
      select 'concept', c.id, null, c.name, null, false, c.updated_at
      from public.concepts c
      where c.workspace_id = (select workspace_id from params)
      union all
      select 'individual', i.id, null, i.name, c.name, false, i.updated_at
      from public.individuals i
      join public.concepts c on c.id = i.concept_id
      where i.workspace_id = (select workspace_id from params)
    ),
    matches as (
      select
        candidate.*,
        case
          when params.q is null then 0::real
          else (
            -- `strpos` and `left` match the query literally, so `%`, `_`,
            -- and `\` in it are not pattern characters.
            case when left(lower(candidate.label), length(params.q)) = params.q then 1 else 0 end
            + extensions.word_similarity(params.q, candidate.label)
          )::real
        end as rank
      from candidates as candidate
      cross join params
      where params.q is null
        or strpos(lower(candidate.label), params.q) > 0
        or params.q operator(extensions.<%) candidate.label
    ),
    ranked as (
      select
        match.*,
        row_number() over (
          partition by match.gadget_type
          order by match.rank desc, match.updated_at desc, match.label, match.gadget_id, match.sub_id
        ) as type_position
      from matches as match
    )
  select
    ranked.gadget_type,
    ranked.gadget_id,
    ranked.sub_id,
    ranked.label,
    ranked.sub_label,
    ranked.has_limited_audience,
    ranked.updated_at,
    ranked.rank
  from ranked
  where ranked.type_position <= 5
  order by ranked.rank desc, ranked.updated_at desc, ranked.label, ranked.gadget_id, ranked.sub_id
  limit (select row_limit from params);
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_can_insert_workspace_resource(p_workspace_id uuid, p_resource_type public.resource_type, p_owner_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_app public.app_type;
begin
  if v_uid is null or p_owner_id is distinct from v_uid then
    return false;
  end if;

  if not (
    p_workspace_id = any (
      array(
        select
          unnest(public.util__get_auth_user_workspaces ())
      )
    )
  ) then
    return false;
  end if;

  v_app := public.util__resource_type_to_app_type (p_resource_type);

  return public.util__auth_user_meets_min_app_role (
    p_workspace_id,
    v_app,
    'editor'::public.role_level
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_may_select_dashboard(p_dashboard_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_ws uuid;
  v_owner uuid;
  v_restricted boolean;
  v_public boolean;
  v_visibility public.dashboard_visibility;
  v_app_role public.role_level;
  v_editor_rank int := public.util__role_level_rank ('editor'::public.role_level);
  v_user_rank int;
  v_eff_rank int;
  v_has_share boolean;
begin
  if v_uid is null then
    return false;
  end if;

  select
    d.workspace_id,
    d.owner_id,
    coalesce(d.is_restricted, false),
    coalesce(d.is_public, false),
    d.visibility
  into v_ws, v_owner, v_restricted, v_public, v_visibility
  from
    public.dashboards d
  where
    d.id = p_dashboard_id;

  if v_ws is null then
    return false;
  end if;

  if v_public then
    return true;
  end if;

  if not (
    v_ws = any (
      array(
        select
          unnest(public.util__get_auth_user_workspaces ())
      )
    )
  ) then
    return false;
  end if;

  -- The effective role is resolved ONCE and reused by both the viewer gate
  -- below and the `draft` gate further down. `util__auth_user_can_access_resource`
  -- is exactly `rank(effective_role) >= rank(min_role)` with a null effective
  -- role meaning "no access", so ranking it here is behaviour-identical to two
  -- calls, but it avoids re-entering `util__resource_effective_role` (a second
  -- dashboards fetch, settings-admin join, share aggregate and app-role probe)
  -- for every draft row the caller does not own. `stable` does not memoize
  -- across rows, so the duplicate call would double per-row cost on the whole
  -- dashboards index.
  v_eff_rank := coalesce(
    public.util__role_level_rank (
      public.util__resource_effective_role (
        'dashboard'::public.resource_type,
        p_dashboard_id
      )
    ), 0);

  if v_eff_rank < public.util__role_level_rank ('viewer'::public.role_level) then
    return false;
  end if;

  if public.util__can_manage_workspace_settings (v_ws) then
    return true;
  end if;

  if v_owner = v_uid then
    return true;
  end if;

  -- `draft` means the owner has not decided this dashboard is ready for anyone
  -- else. Owners and settings admins short-circuit above; what remains here is
  -- share holders and workspace app roles, and for a draft those need edit
  -- rights rather than mere read access.
  if v_visibility = 'draft'::public.dashboard_visibility
    and v_eff_rank < v_editor_rank then
    return false;
  end if;

  select exists (
    select
      1
    from
      public.resource_shares rs
    where
      rs.workspace_id = v_ws and
      rs.resource_type = 'dashboard'::public.resource_type and
      rs.resource_id = p_dashboard_id and
      (
        rs.principal_type = 'workspace'::public.share_principal_type or
        (
          rs.principal_type = 'user'::public.share_principal_type and
          rs.principal_id = v_uid
        ) or
        (
          rs.principal_type = 'user_group'::public.share_principal_type and
          exists (
            select
              1
            from
              public.user_group_memberships ugm
            where
              ugm.user_group_id = rs.principal_id and
              ugm.user_id = v_uid
          ) and
          (
            rs.requires_app_access = false or
            public.util__get_auth_user_app_role (
              v_ws,
              'dashboards'::public.app_type
            ) is not null
          )
        )
      )
  )
  into v_has_share;

  -- Restricted rows never inherit workspace app roles; require a share grant.
  if v_restricted then
    return coalesce(v_has_share, false);
  end if;

  v_app_role := public.util__get_auth_user_app_role (
    v_ws,
    'dashboards'::public.app_type
  );
  v_user_rank := coalesce(public.util__role_level_rank (v_app_role), 0);

  if v_user_rank < v_editor_rank then
    return true;
  end if;

  if v_has_share then
    return true;
  end if;

  return false;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__auth_user_may_select_resource_base(p_resource_type public.resource_type, p_resource_id uuid, p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    p_workspace_id = any (
      array(
        select unnest(public.util__get_auth_user_workspaces ())
      )
    ) and
    public.util__auth_user_can_access_resource (
      p_resource_type,
      p_resource_id,
      'viewer'::public.role_level
    );
$function$
;


  create policy "User can SELECT activity_events in their workspace"
  on "public"."activity_events"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "
  User can SELECT attribute_mappings__dataset_column
"
  on "public"."attribute_mappings__dataset_column"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "
  User can SELECT attribute_mappings__manual_entry
"
  on "public"."attribute_mappings__manual_entry"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT comment_gadget_refs in their workspace"
  on "public"."comment_gadget_refs"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT comment_mentions in their workspace"
  on "public"."comment_mentions"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT comment_reactions in their workspace"
  on "public"."comment_reactions"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Author can UPDATE their own live comments"
  on "public"."comments"
  as permissive
  for update
  to authenticated
using (((author_user_id = ( SELECT auth.uid() AS uid)) AND (deleted_at IS NULL) AND (workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))))
with check (((author_user_id = ( SELECT auth.uid() AS uid)) AND (workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))));



  create policy "User can INSERT their own comments in their workspace"
  on "public"."comments"
  as permissive
  for insert
  to authenticated
with check (((author_user_id = ( SELECT auth.uid() AS uid)) AND (workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))));



  create policy "User can SELECT comments in their workspace"
  on "public"."comments"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "
  User can SELECT concept_attributes
"
  on "public"."concept_attributes"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT concept_statuses in their workspace"
  on "public"."concept_statuses"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT concepts"
  on "public"."concepts"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can SELECT individuals in their workspace"
  on "public"."individuals"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Members can SELECT plugin content imports"
  on "public"."plugin_content_imports"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Members can SELECT plugin data slot bindings"
  on "public"."plugin_data_slot_bindings"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Members can SELECT plugin installations"
  on "public"."plugin_installations"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Members can select resource_shares in their workspaces"
  on "public"."resource_shares"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "Members can select role_group_app_roles"
  on "public"."role_group_app_roles"
  as permissive
  for select
  to authenticated
using ((EXISTS ( SELECT 1
   FROM public.role_groups rg
  WHERE ((rg.id = role_group_app_roles.role_group_id) AND (rg.workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))))));



  create policy "Members can select role_groups in their workspaces"
  on "public"."role_groups"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "User can select subscriptions they own or for their workspace"
  on "public"."subscriptions"
  as permissive
  for select
  to authenticated
using (((subscription_owner_id = ( SELECT auth.uid() AS uid)) OR (workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))));



  create policy "Members can select user_group_memberships"
  on "public"."user_group_memberships"
  as permissive
  for select
  to authenticated
using ((EXISTS ( SELECT 1
   FROM public.user_groups ug
  WHERE ((ug.id = user_group_memberships.user_group_id) AND (ug.workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))))));



  create policy "Members can select user_groups in their workspaces"
  on "public"."user_groups"
  as permissive
  for select
  to authenticated
using ((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))));



  create policy "
  User can DELETE invites they sent in their workspace
"
  on "public"."workspace_invites"
  as permissive
  for delete
  to authenticated
using (((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))) AND (invited_by = ( SELECT auth.uid() AS uid))));



  create policy "
  User can INSERT invites they sent to their workspace
"
  on "public"."workspace_invites"
  as permissive
  for insert
  to authenticated
with check (((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))) AND (invited_by = ( SELECT auth.uid() AS uid))));



  create policy "
  User can UPDATE invites they sent in their workspace
"
  on "public"."workspace_invites"
  as permissive
  for update
  to authenticated
with check (((workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest))) AND (invited_by = ( SELECT auth.uid() AS uid))));



  create policy "User can select invites they sent from their workspace"
  on "public"."workspace_invites"
  as permissive
  for select
  to authenticated
using (((invited_by = ( SELECT auth.uid() AS uid)) AND (workspace_id = ANY (ARRAY( SELECT unnest(public.util__get_auth_user_workspaces()) AS unnest)))));



