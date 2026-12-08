/**
 * The Supabase Auth "before user created" hook. Auth calls it with the
 * pending user on every public sign-up, before any row is written, and
 * creates the user only when it returns an empty object.
 *
 * It rejects an address on a disposable domain. The rejection message is a
 * fixed marker, not prose: a client can recognise it and show its own copy,
 * and a script calling the Auth API directly needs no explanation.
 *
 * Fails open. A sign-up must never be blocked because this check itself
 * broke or ran out of time, so any error, including a cancelled statement
 * such as a statement timeout, is logged as a warning and the sign-up is
 * allowed.
 *
 * `security definer` lets it read the `private` list without that schema or
 * table granting anything to the Auth server's role. It takes no identifiers
 * from the caller and runs one indexed lookup.
 *
 * @param event The hook payload. The address is at `user.email`.
 * @returns An empty object to allow, or an `error` object to reject.
 */
create or replace function public.auth_hook__before_user_created (event jsonb) returns jsonb as $$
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
$$ language plpgsql security definer
set
  search_path = '';

revoke all on function public.auth_hook__before_user_created (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- The Auth server connects as this role. It is the only caller.
grant
execute on function public.auth_hook__before_user_created (jsonb) to supabase_auth_admin;
