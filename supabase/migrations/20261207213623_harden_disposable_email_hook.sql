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
  when query_canceled then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
  when others then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
end;
$function$
;


