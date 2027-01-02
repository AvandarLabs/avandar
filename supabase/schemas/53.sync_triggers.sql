/**
 * Erases the kept versions of records whose proof of deletion was erased.
 * Nobody may read them without it, so their content must not stay either. A
 * part of child records goes with the proof of its first record, because one
 * part never mixes records of different people.
 */
create or replace function private.sync_deletion_evidence__erase_versions () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  delete from public.sync_replaced_versions v
  using erased e
  where v.deletion_id = e.id;

  delete from public.sync_replaced_versions v
  using (
    select
      k.id,
      named.workspace_id,
      named.deleted_at,
      c.table_id,
      (k.value -> 0 ->> private.sync_access__key_column (c.table_id))::uuid as row_id
    from public.sync_replaced_versions k
    inner join private.sync_deletion_evidence named on named.id = k.deletion_id
    cross join lateral (select split_part(k.field_name, ':', 2) as table_id) c
    where
      k.field_name like 'children:%' and
      k.workspace_id in (select e.workspace_id from erased e)
  ) part
  inner join erased e on
    e.table_id = part.table_id and
    e.row_id = part.row_id and
    e.workspace_id = part.workspace_id and
    e.deleted_at = part.deleted_at
  where v.id = part.id;
  return null;
end;
$$;

revoke
execute on function private.sync_deletion_evidence__erase_versions ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__sync_deletion_evidence__erase_versions
after delete on private.sync_deletion_evidence referencing old table as erased for each statement
execute function private.sync_deletion_evidence__erase_versions ();

/** Erases the kept versions of a comment once its author deletes it. */
create or replace function private.sync_replaced_versions__erase_comment () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  delete from public.sync_replaced_versions v
  where
    v.table_id = 'comments' and
    v.row_id = new.id and
    v.workspace_id = new.workspace_id and
    v.deletion_id is null;
  return null;
end;
$$;

revoke
execute on function private.sync_replaced_versions__erase_comment ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__comments__erase_replaced_versions
after
update on public.comments for each row when (
  old.deleted_at is null and
  new.deleted_at is not null
)
execute function private.sync_replaced_versions__erase_comment ();

-- In these tables the record itself decides who reads it, so what was kept of
-- one that goes without proof goes with it. Add a trigger for each new table of
-- this kind. `deletion.test.sql` fails for a table without one.
create trigger tr__dashboards__remove_unproven_versions
after delete on public.dashboards referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__data_pages__publish_settings__remove_unproven_versions
after delete on public.data_pages__publish_settings referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__dataset_columns__remove_unproven_versions
after delete on public.dataset_columns referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__remove_unproven_versions
after delete on public.datasets referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__csv_file__remove_unproven_versions
after delete on public.datasets__csv_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__google_sheets__remove_unproven_versions
after delete on public.datasets__google_sheets referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__open_data__remove_unproven_versions
after delete on public.datasets__open_data referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__pdf_file__remove_unproven_versions
after delete on public.datasets__pdf_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__virtual__remove_unproven_versions
after delete on public.datasets__virtual referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__xlsx_file__remove_unproven_versions
after delete on public.datasets__xlsx_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__dexie_dbs__remove_unproven_versions
after delete on public.dexie_dbs referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__maps__remove_unproven_versions
after delete on public.maps referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__tokens__google__remove_unproven_versions
after delete on public.tokens__google referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__workspace_invites__remove_unproven_versions
after delete on public.workspace_invites referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

-- Kept versions go with their workspace.
alter table public.sync_replaced_versions
add constraint sync_replaced_versions__workspace_id_fkey foreign key (workspace_id) references public.workspaces (id) on update cascade on delete cascade;

create index sync_replaced_versions__workspace on public.sync_replaced_versions (workspace_id);

/**
 * Files a kept version under the workspace of its record, whatever scope the
 * request named. A record outside every workspace keeps a version without one.
 *
 * The record is read at the moment its version is stored: after an edit and
 * before a delete. A record that an edit moves to another workspace therefore
 * leaves its version with the new one. A version whose record cannot be found
 * keeps the workspace it was given. A deleted comment keeps no version, also
 * when the save that deletes it replaces a newer text.
 */
create or replace function private.sync_replaced_versions__set_workspace () returns trigger language plpgsql security definer
set
  search_path = '' as $$
declare
  v_row jsonb;
begin
  execute format(
    'select to_jsonb(t) from public.%I t where t.%I = $1',
    new.table_id,
    private.sync_access__key_column (new.table_id)
  )
  into v_row
  using new.row_id;
  if new.table_id = 'comments' and v_row ->> 'deleted_at' is not null then
    return null;
  end if;
  if v_row is not null then
    new.workspace_id := private.sync_access__workspace_id (new.table_id, v_row);
  end if;
  return new;
end;
$$;

revoke
execute on function private.sync_replaced_versions__set_workspace ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__sync_replaced_versions__set_workspace before insert on public.sync_replaced_versions for each row
execute function private.sync_replaced_versions__set_workspace ();
