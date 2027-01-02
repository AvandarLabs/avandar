/**
 * The page an author is working on, for pages in the DataPageDocument format.
 * A page is in that format exactly when it has a row here. Only people who can
 * edit the page can read or change its draft.
 */
create table public.data_pages__drafts (
  -- The page. One draft per page.
  data_page_id uuid primary key references public.data_pages (id) on update cascade on delete cascade,
  -- The page's content, stored exactly as the app wrote it.
  document jsonb not null,
  -- Goes up by one with every save.
  revision bigint not null,
  -- What the page held before its first draft, when it held anything.
  original_config jsonb,
  -- Timestamp of the last save.
  updated_at timestamptz not null default now(),
  -- Who saved last.
  updated_by uuid references auth.users (id) on update cascade on delete set null
);

alter table public.data_pages__drafts enable row level security;

grant
select
,
  insert,
update on table public.data_pages__drafts to authenticated;

grant
select
,
  insert,
update,
delete on table public.data_pages__drafts to service_role;

/**
 * Accepts a new draft only as revision 1, and a changed one only as the stored
 * revision plus 1. A caller that started from an older revision is refused with
 * the hint `stale_draft`, whichever way it writes. It also fills in who saved,
 * when, and the page's earlier content, so that a caller cannot.
 */
create or replace function public.data_pages__drafts__guard_revision () returns trigger language plpgsql
set
  search_path = '' as $$
begin
  -- Deleting an account clears its name from the rows it saved.
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and
    new.updated_by is null and
    new.data_page_id = old.data_page_id and
    new.revision = old.revision and
    new.document = old.document and
    new.original_config is not distinct from old.original_config and
    new.updated_at = old.updated_at then
    return new;
  end if;

  if jsonb_typeof(new.document) is distinct from 'object' then
    raise exception 'A page draft must be a JSON object'
      using errcode = 'invalid_parameter_value', hint = 'invalid_draft_document';
  end if;

  if (tg_op = 'INSERT' and new.revision is distinct from 1) or
    (
      tg_op = 'UPDATE' and
      (new.data_page_id <> old.data_page_id or new.revision is distinct from old.revision + 1)
    ) then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;

  if tg_op = 'INSERT' then
    -- Serialize the first draft with saves to the same page. At READ COMMITTED
    -- a prior config write supplies the latest content. A later one waits for
    -- the draft to commit before its trigger checks for the draft.
    select nullif(p.config, '{}'::jsonb)
    into new.original_config
    from public.data_pages p
    where p.id = new.data_page_id
    for no key update;

    -- The page's update policy can hide a row during deletion. Do not mistake
    -- an inaccessible config for an empty one.
    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  else
    new.original_config := old.original_config;
  end if;

  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger tr__data_pages__drafts__guard_revision before insert or
update on public.data_pages__drafts for each row
execute function public.data_pages__drafts__guard_revision ();

/**
 * Refuses old-format content for a page that has a draft. A tab with an older
 * version of the app would otherwise write over a page it does not understand.
 * Emptying `config` stays possible. The draft lookup bypasses RLS so the rule
 * also holds for a caller who cannot read the draft.
 */
create or replace function public.data_pages__keep_config_with_draft () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  if new.config is distinct from old.config and
    new.config <> '{}'::jsonb and
    exists (select 1 from public.data_pages__drafts d where d.data_page_id = new.id) then
    raise exception 'This page is in a newer format'
      using errcode = 'check_violation', hint = 'data_page_has_draft';
  end if;
  return new;
end;
$$;

create trigger tr__data_pages__keep_config_with_draft before
update of config on public.data_pages for each row
execute function public.data_pages__keep_config_with_draft ();

/**
 * Whether the author has an ownership, settings, or sharing grant for a draft.
 * Public page visibility does not grant access to its unpublished content.
 * Callers must also check effective edit rights and page read access.
 */
create or replace function public.data_pages__auth_user_has_draft_grant (p_data_page_id uuid) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select exists (
    select 1
    from public.data_pages p
    where
      p.id = p_data_page_id and
      (select auth.uid()) is not null and
      (
        p.owner_id = (select auth.uid()) or
        public.util__can_manage_workspace_settings(p.workspace_id) or
        public.util__auth_user_has_resource_share(
          'data_page'::public.resource_type,
          p.id,
          p.workspace_id,
          'data_pages'::public.app_type
        )
      )
  );
$$;

revoke
execute on function public.data_pages__auth_user_has_draft_grant (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.data_pages__auth_user_has_draft_grant (uuid) to authenticated;

/**
 * Locks the page for a draft picture's metadata write. Storage can write
 * metadata in a privileged transaction after its permission check rolls
 * back. Take the lock on the write so a delete claim waits for earlier
 * uploads to commit and later uploads are refused.
 */
create or replace function private.data_pages__guard_draft_picture_insert () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  perform 1
  from public.data_pages
  where
    data_pages.id = public.util__data_page_picture_page_id (new.name) and
    data_pages.snapshot_transition_kind is distinct from 'delete'
  for share;

  if not found then
    -- Match the policy denial because this trigger runs before RLS.
    raise exception 'new row violates row-level security policy for table "objects"'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

revoke all on function private.data_pages__guard_draft_picture_insert ()
from
  public,
  anon,
  authenticated,
  service_role;

-- Lock the page during the metadata write, including privileged uploads.
create trigger tr__objects__guard_draft_picture_insert before insert on storage.objects for each row when (new.bucket_id = 'data-page-pictures')
execute function private.data_pages__guard_draft_picture_insert ();

/**
 * Keeps draft pictures out of ordinary Storage deletes until both the file
 * and the saved draft are over a day old and the draft omits the file.
 * Storage removes bytes only for the metadata rows it deletes.
 * Page deletion and service-role maintenance bypass these conditions.
 */
create or replace function private.data_pages__guard_draft_picture_delete () returns trigger language plpgsql security definer
set
  search_path = '' as $$
declare
  v_page_id uuid := public.util__data_page_picture_page_id(old.name);
  v_transition public.data_page_snapshot_transition_kind;
  v_claim_revision uuid;
  v_document jsonb;
  v_draft_updated_at timestamptz;
  v_cutoff timestamptz;
begin
  if current_setting('role', true) = 'service_role' then
    return old;
  end if;

  -- Draft saves and deletion claims lock the page before its draft.
  select p.snapshot_transition_kind, p.snapshot_transition_revision
  into v_transition, v_claim_revision
  from public.data_pages p
  where p.id = v_page_id
  for share;

  if not found then
    return old;
  end if;

  -- Storage exposes the request headers to the row delete. The header binds
  -- whole-page picture cleanup to this page and its active delete claim.
  if v_transition = 'delete' and
    (nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info') =
      format('avandar-data-page-picture-delete/%s/%s', v_page_id, v_claim_revision) and
    public.util__auth_user_can_delete_resource ('data_page'::public.resource_type, v_page_id) then
    return old;
  end if;

  select d.document, d.updated_at into v_document, v_draft_updated_at
  from public.data_pages__drafts d
  where d.data_page_id = v_page_id
  for share;

  -- Read the clock after waiting for any concurrent save.
  v_cutoff := clock_timestamp() - interval '24 hours';
  if v_draft_updated_at is null or v_draft_updated_at >= v_cutoff or
    old.created_at is null or old.created_at >= v_cutoff then
    return null;
  end if;

  -- Look for the exact JSON string even in a document from a newer editor.
  if strpos(v_document::text, to_jsonb(split_part(old.name, '/', 2))::text) > 0 then
    return null;
  end if;

  return old;
end;
$$;

revoke all on function private.data_pages__guard_draft_picture_delete ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__objects__guard_draft_picture_delete before delete on storage.objects for each row when (old.bucket_id = 'data-page-pictures')
execute function private.data_pages__guard_draft_picture_delete ();

/** A page cannot be created under an ID that still has pictures. */
create or replace function private.data_pages__refuse_id_with_pictures () returns trigger language plpgsql security definer volatile
set
  search_path = '' as $$
begin
  if exists (
    select 1
    from storage.objects o
    where
      o.bucket_id = 'data-page-pictures' and
      o.name collate pg_catalog."C" like new.id::text || '/%'
  ) then
    raise exception 'new row violates row-level security policy for table "data_pages"'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

revoke all on function private.data_pages__refuse_id_with_pictures ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__data_pages__refuse_id_with_pictures
after insert on public.data_pages for each row
execute function private.data_pages__refuse_id_with_pictures ();

-- Both checks are needed. The first says the role is high enough. The second is
-- the rule for reading the page itself, which leaves out other members' pages
-- that nobody shared with this person.
-- The final grant check also keeps public pages' drafts private to editors.
create policy "People who can edit a page can read its draft" on public.data_pages__drafts for
select
  to authenticated using (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      data_page_id
    ) and
    public.util__auth_user_may_select_data_page (data_page_id) and
    public.data_pages__auth_user_has_draft_grant (data_page_id)
  );

create policy "People who can edit a page can add its draft" on public.data_pages__drafts for insert to authenticated
with
  check (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      data_page_id
    ) and
    public.util__auth_user_may_select_data_page (data_page_id) and
    public.data_pages__auth_user_has_draft_grant (data_page_id)
  );

create policy "People who can edit a page can change its draft" on public.data_pages__drafts
for update
  to authenticated using (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      data_page_id
    ) and
    public.util__auth_user_may_select_data_page (data_page_id) and
    public.data_pages__auth_user_has_draft_grant (data_page_id)
  )
with
  check (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      data_page_id
    ) and
    public.util__auth_user_may_select_data_page (data_page_id) and
    public.data_pages__auth_user_has_draft_grant (data_page_id)
  );

revoke
execute on function public.data_pages__drafts__guard_revision ()
from
  public,
  anon,
  authenticated,
  service_role;

revoke
execute on function public.data_pages__keep_config_with_draft ()
from
  public,
  anon,
  authenticated,
  service_role;
