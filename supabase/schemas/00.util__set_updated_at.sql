/**
 * Stamps the row's `updated_at` column with the current time.
 *
 * @returns NEW, with `updated_at` set.
 */
create or replace function public.util__set_updated_at () returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no
-- Data API role needs a grant for the trigger to fire.
revoke
execute on function public.util__set_updated_at ()
from
  public,
  anon,
  authenticated,
  service_role;
