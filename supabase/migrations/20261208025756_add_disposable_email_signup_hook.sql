  create table "private"."disposable_email_domains" (
    "domain" text not null
      );


alter table "private"."disposable_email_domains" enable row level security;

CREATE UNIQUE INDEX disposable_email_domains_pkey ON private.disposable_email_domains USING btree (domain);

alter table "private"."disposable_email_domains" add constraint "disposable_email_domains_pkey" PRIMARY KEY using index "disposable_email_domains_pkey";

alter table "private"."disposable_email_domains" add constraint "disposable_email_domains__domain_is_lower_case" CHECK ((domain = lower(domain))) not valid;

alter table "private"."disposable_email_domains" validate constraint "disposable_email_domains__domain_is_lower_case";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.util__is_disposable_email(p_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with domain_labels as (
    select string_to_array(rtrim(public.util__email_domain(p_email), '.'), '.') as labels
  ),
  candidate_domains as (
    select array_to_string(labels[label_index:], '.') as domain
    from
      domain_labels,
      generate_subscripts(labels, 1) as label_index
    where
      label_index = 1 or
      label_index < array_length(labels, 1)
  )
  select exists (
    select 1
    from
      candidate_domains
      join private.disposable_email_domains using (domain)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.auth_hook__before_user_created(event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.util__is_disposable_email(event -> 'user' ->> 'email') then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 400,
        'message', 'disposable_email_not_allowed'
      )
    );
  end if;

  return '{}'::jsonb;
exception
  -- `when others` does not catch a cancelled statement, such as a statement
  -- timeout, so that case has its own handler.
  when query_canceled then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
  when others then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
end;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.util__is_disposable_email(p_email text) from public, anon, authenticated, service_role;
revoke all privileges on function public.auth_hook__before_user_created(event jsonb) from public, anon, authenticated, service_role, supabase_auth_admin;
grant EXECUTE on function public.auth_hook__before_user_created(event jsonb) to "supabase_auth_admin";
