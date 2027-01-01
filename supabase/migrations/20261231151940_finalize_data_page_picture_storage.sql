set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.data_pages__refuse_id_with_pictures()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.data_pages__guard_draft_picture_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE TRIGGER tr__data_pages__refuse_id_with_pictures AFTER INSERT ON public.data_pages FOR EACH ROW EXECUTE FUNCTION private.data_pages__refuse_id_with_pictures();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.data_pages__refuse_id_with_pictures() from public, anon, authenticated, service_role;
