/**
 * Persistent identity of this database installation. The owner refreshes this
 * materialized view after restoring a backup so clients compare every key.
 */
create materialized view private.sync_state as
select
  gen_random_uuid() as server_id;

grant
select
  on private.sync_state to authenticated;
