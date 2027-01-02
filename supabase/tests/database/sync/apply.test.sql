\set ON_ERROR_STOP on
begin isolation level repeatable read;
set search_path = extensions, public;

insert into auth.users (id, email, aud, role) values
  ('d2000001-0000-4000-8000-000000000001', 'sync-apply@test.dev', 'authenticated', 'authenticated'),
  ('d2000002-0000-4000-8000-000000000002', 'sync-apply-other@test.dev', 'authenticated', 'authenticated');

create table public.sync_apply_probe (
  id uuid primary key,
  owner_id uuid not null default auth.uid(),
  label text not null,
  amount numeric,
  stamp timestamptz,
  parent_id uuid references public.sync_apply_probe(id) on delete cascade,
  unique (label) deferrable initially deferred
);
alter table public.sync_apply_probe enable row level security;
create policy probe_read on public.sync_apply_probe for select to authenticated using (true);
create policy probe_write on public.sync_apply_probe for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.sync_apply_probe to authenticated;
-- The probe has no read rule. Without this hook a delete keeps the child
-- records of every table, as on a host that has no such rules.
drop function private.sync_read_scope (text, jsonb);

/** Builds requests for the installed public RPC under the current role. */
create function pg_temp.apply_probe(changes jsonb, operation_id uuid default gen_random_uuid(), extra jsonb default '{}')
returns jsonb language sql as $$
  select public.sync_apply(jsonb_build_object('contract',1,'workspaceId',null,
    'operationId',operation_id,'changes',changes) || extra);
$$;

select no_plan();
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d2000001-0000-4000-8000-000000000001","role":"authenticated"}',true);
select pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"insert","data":{"label":"first"}}]',
  'd2900001-0000-4000-8000-000000000001') from generate_series(1,5);
select is((select count(*) from public.sync_apply_probe),1::bigint,'five repeats commit one change');
reset role;
select is((select count(*) from private.sync_receipts where operation_id='d2900001-0000-4000-8000-000000000001'),1::bigint,'five repeats keep one receipt');
set local role authenticated;
set constraints all deferred;
select is(pg_temp.apply_probe('[
  {"table":"sync_apply_probe","key":"d2100002-0000-4000-8000-000000000002","kind":"insert","data":{"label":"duplicate"}},
  {"table":"sync_apply_probe","key":"d2100003-0000-4000-8000-000000000003","kind":"insert","data":{"label":"duplicate"}}
]')->>'reason','conflict','deferred uniqueness refuses the batch before settlement');
select is((select count(*) from public.sync_apply_probe where label='duplicate'),0::bigint,'deferred failure leaves no partial write');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","from":{"label":"first"},"data":{"label":"second"}}]')->>'status','accepted','typed update consumes observed values');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","from":{"label":"first"},"onlyIfUnchanged":true,"data":{"label":"third"}}]')->>'reason','changed','strict snapshot refuses a stale value');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","from":{"label":"first"},"data":{"label":"third"}}]')->>'status','accepted','later changed field wins');
select is((select label from public.sync_apply_probe limit 1),'third','conflicting typed update is installed');
select is((select count(*) from public.sync_replaced_versions where table_id='sync_apply_probe'),1::bigint,'a replaced value is kept once');
select is((select value from public.sync_replaced_versions where table_id='sync_apply_probe'),'"second"'::jsonb,'replacement preserves the server value');
select is((select previous_user_id from public.sync_replaced_versions where table_id='sync_apply_probe'),'d2000001-0000-4000-8000-000000000001'::uuid,'replacement identifies the previous field writer');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","from":{"label":"third"},"data":{"label":"second"}}]')->>'status','accepted','restoration is a new ordinary checked edit');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100004-0000-4000-8000-000000000004","kind":"upsert","data":{"label":"upsert"}}]')->>'status','accepted','upsert inserts a missing primary key');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100004-0000-4000-8000-000000000004","kind":"upsert","from":{"label":"upsert"},"data":{"label":"upsert-edited"}}]')->>'status','accepted','upsert updates the same primary key');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100005-0000-4000-8000-000000000005","kind":"upsert","data":{"label":"upsert-edited"}}]')->>'reason','conflict','upsert cannot take another row unique key');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","data":{"label":"requires-changed"}}]',gen_random_uuid(),
 '{"requires":[{"table":"sync_apply_probe","key":"d2100004-0000-4000-8000-000000000004","from":{"label":"upsert"}}]}')->>'reason','changed','changed required input refuses derived output');
select is((select label from public.sync_apply_probe where id='d2100001-0000-4000-8000-000000000001'),'second','required input refusal makes no change');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","data":{"amount":"12345678901234567890.123456789"}}]')->>'status','accepted','a high-precision numeric update is accepted');
select is(jsonb_typeof(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","data":{"amount":"12345678901234567890.123456789"}}]')->'rows'->'sync_apply_probe'->0->'amount'),'string','numeric values are returned as JSON strings');
select is((select amount::text from public.sync_apply_probe where id='d2100001-0000-4000-8000-000000000001'),'12345678901234567890.123456789','numeric conversion does not round');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","data":{"stamp":"infinity"}}]')->>'reason','invalid_data','non-finite timestamps are refused');
select throws_ok($q$select private.sync_receipts__claim(gen_random_uuid(),repeat('a',64))$q$,'42501','Direct receipt helper access is not permitted','claim rejects direct calls with exact SQLSTATE');
select throws_ok($q$select private.sync_receipts__settle(gen_random_uuid(),repeat('a',64),'accepted',null)$q$,'42501','Direct receipt helper access is not permitted','settlement rejects direct calls with exact SQLSTATE');
select throws_ok($q$select private.sync_last_writers__record('sync_apply_probe',gen_random_uuid(),'label',gen_random_uuid(),'null','null')$q$,'42501','Direct sync metadata access is not permitted','writer metadata rejects direct calls');
select throws_ok($q$select private.sync_replaced_versions__record(null,'sync_apply_probe',gen_random_uuid(),'label','null',null,gen_random_uuid())$q$,'42501','Direct sync metadata access is not permitted','replacement metadata rejects direct calls');
select set_config('request.jwt.claims','{"sub":"d2000002-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((select count(*) from public.sync_replaced_versions),0::bigint,'a third party cannot read replacement content');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","data":{"label":"wrong-owner"}}]')->>'reason','unavailable','write policies refuse another owner');
select set_config('request.jwt.claims','{"sub":"d2000001-0000-4000-8000-000000000001","role":"authenticated"}',true);
update public.sync_replaced_versions set reviewed_at='1900-01-01';
select ok((select bool_and(reviewed_at>=now()) from public.sync_replaced_versions),'review starts retention at server time');
reset role;
select is(private.sync_replaced_versions__cleanup(),0::bigint,'reviewed content remains for thirty days');
alter table public.sync_replaced_versions disable trigger tr__sync_replaced_versions__review;
update public.sync_replaced_versions set reviewed_at=now()-interval '31 days';
alter table public.sync_replaced_versions enable trigger tr__sync_replaced_versions__review;
select is(private.sync_replaced_versions__cleanup(),1::bigint,'cleanup removes reviewed content after thirty days');
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100004-0000-4000-8000-000000000004","kind":"delete","from":{"label":"upsert-edited"}}]')->>'status','accepted','delete uses the ordinary DELETE grant');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100004-0000-4000-8000-000000000004","kind":"update","from":{"label":"upsert-edited"},"data":{"label":"missing"}}]')->>'reason','unavailable','missing rows have no unproved deletion claim');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100006-0000-4000-8000-000000000006","kind":"insert","data":{"label":"parent"}},{"table":"sync_apply_probe","key":"d2100007-0000-4000-8000-000000000007","kind":"insert","data":{"label":"child","parent_id":"d2100006-0000-4000-8000-000000000006"}}]')->>'status','accepted','bulk insert preserves typed parent references');
select is(pg_temp.apply_probe(jsonb_set('[{"table":"sync_apply_probe","key":"d2100006-0000-4000-8000-000000000006","kind":"delete","onlyIfUnchanged":true,"children":[{"table":"sync_apply_probe","column":"parent_id","columns":["id","label"],"digest":"0000000000000000000000000000000000000000000000000000000000000000"}]}]'::jsonb,
 '{0,from}',(select to_jsonb(p) from public.sync_apply_probe p where id='d2100006-0000-4000-8000-000000000006')))->>'reason','changed','strict deletion checks child digest');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100006-0000-4000-8000-000000000006","kind":"update","from":{"label":"parent"},"data":{"label":"newer parent"}}]')->>'status','accepted','a newer parent edit reaches the server');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100006-0000-4000-8000-000000000006","kind":"delete","from":{"label":"parent"},"children":[{"table":"sync_apply_probe","column":"parent_id","columns":["id","label"],"digest":"0000000000000000000000000000000000000000000000000000000000000000"}]}]')->>'status','accepted','a stale deletion removes the parent and its children atomically');
reset role;
select is((select value->>'label' from public.sync_replaced_versions where row_id='d2100006-0000-4000-8000-000000000006' and field_name='$row'),'newer parent','deletion retains the changed parent with its children');
select is((select value->0->>'label' from public.sync_replaced_versions where row_id='d2100006-0000-4000-8000-000000000006' and field_name='children:sync_apply_probe:0'),'child','deletion retains changed children together');
set local role authenticated;
select is(pg_temp.apply_probe(jsonb_build_array(jsonb_build_object('table','sync_apply_probe',
 'key','d2100001-0000-4000-8000-000000000001','kind','update','onlyIfUnchanged',true,
 'from',(select to_jsonb(p) from public.sync_apply_probe p where id='d2100001-0000-4000-8000-000000000001'),
 'data','{"label":"strict success"}'::jsonb)))->>'status','accepted','a complete unchanged typed snapshot succeeds');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"update","from":{"label":"second"},"data":{"label":"conflict before revoke"}}]')->>'status','accepted','a replacement exists before access is revoked');
reset role;
drop policy probe_read on public.sync_apply_probe;
create policy probe_read on public.sync_apply_probe for select to authenticated using(owner_id=auth.uid());
update public.sync_apply_probe set owner_id='d2000002-0000-4000-8000-000000000002' where id='d2100001-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*) from public.sync_replaced_versions),0::bigint,'losing source access hides retained content from an involved writer');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100001-0000-4000-8000-000000000001","kind":"insert","data":{"label":"first"}}]',
  'd2900001-0000-4000-8000-000000000001')->'rows'->'sync_apply_probe','[]'::jsonb,'accepted replay respects current visibility');
reset role;
/** Tests that settlement waits for a deferred constraint trigger. */
create function pg_temp.refuse_deferred_probe() returns trigger language plpgsql as $$
begin
 if new.label='deferred-trigger' then raise exception 'Deferred test constraint' using errcode='23514'; end if;
 return new;
end;
$$;
create constraint trigger tr__sync_apply_probe__deferred after insert on public.sync_apply_probe
  deferrable initially deferred for each row execute function pg_temp.refuse_deferred_probe();
set local role authenticated;
set constraints all deferred;
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100008-0000-4000-8000-000000000008","kind":"insert","data":{"label":"before-deferred"}},{"table":"sync_apply_probe","key":"d2100009-0000-4000-8000-000000000009","kind":"insert","data":{"label":"deferred-trigger"}}]')->>'reason','constraint_violation','deferred trigger failure settles a refusal');
select is((select count(*) from public.sync_apply_probe where label in ('before-deferred','deferred-trigger')),0::bigint,'deferred trigger failure rolls back both rows');
reset role;
insert into public.sync_apply_probe(id,owner_id,label) values('d2100010-0000-4000-8000-000000000010','d2000001-0000-4000-8000-000000000001','upsert existing');
create policy probe_insert_guard on public.sync_apply_probe as restrictive for insert to authenticated with check (false);
set local role authenticated;
select throws_ok($q$insert into public.sync_apply_probe(id,label) values('d2100010-0000-4000-8000-000000000010','upsert denied') on conflict(id) do update set label=excluded.label$q$,
 '42501',null,'ordinary upsert honors INSERT policies even on a conflict');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100010-0000-4000-8000-000000000010","kind":"upsert","data":{"label":"upsert denied"}}]')->>'reason','forbidden','existing-key upsert honors ordinary INSERT policies');
reset role;
drop policy probe_insert_guard on public.sync_apply_probe;
/** Models a deferred rule that derives the final stored value. */
create function pg_temp.normalize_deferred_probe() returns trigger language plpgsql as $$
begin
 if new.label='normalize-deferred' then
   update public.sync_apply_probe set label='server-normalized' where id=new.id;
 end if;
 return new;
end;
$$;
create constraint trigger tr__sync_apply_probe__normalize_deferred after insert on public.sync_apply_probe
 deferrable initially deferred for each row execute function pg_temp.normalize_deferred_probe();
set local role authenticated;
set constraints all deferred;
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100011-0000-4000-8000-000000000011","kind":"insert","data":{"label":"normalize-deferred"}}]')->'rows'->'sync_apply_probe'->0->>'label',
 'server-normalized','accepted rows reflect deferred trigger changes');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100011-0000-4000-8000-000000000011","kind":null,"data":{"label":"invalid-kind"}}]')->>'reason',
 'unsupported_kind','missing mutation kind never defaults to an update');
select is(pg_temp.apply_probe(jsonb_build_array(jsonb_build_object(
 'table','sync_apply_probe','key','d2100091-0000-4000-8000-000000000091',
 'kind','insert','data',jsonb_build_object('label',repeat('x',4194304)))))->>'reason',
 'oversized_input','oversized input returns a safe refusal');
-- The size limit belongs to the operation like any other refusal, so the ID
-- cannot carry a different request afterwards.
select is(pg_temp.apply_probe(jsonb_build_array(jsonb_build_object(
 'table','sync_apply_probe','key','d2100092-0000-4000-8000-000000000092',
 'kind','insert','data',jsonb_build_object('label',repeat('y',4194304)))),
 'd2900092-0000-4000-8000-000000000092')->>'reason','oversized_input','an oversized request is refused');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100092-0000-4000-8000-000000000092","kind":"insert","data":{"label":"small"}}]',
 'd2900092-0000-4000-8000-000000000092')->>'reason','id_reused','the ID of an oversized request cannot be used for another request');
select is(pg_temp.apply_probe(jsonb_build_array(jsonb_build_object(
 'table','sync_apply_probe','key','d2100092-0000-4000-8000-000000000092',
 'kind','insert','data',jsonb_build_object('label',repeat('y',4194304)))),
 'd2900092-0000-4000-8000-000000000092')->>'reason','oversized_input','the same oversized request gets the same answer');
reset role;
select is((select status||' '||reason from private.sync_receipts where operation_id='d2900092-0000-4000-8000-000000000092'),
 'refused oversized_input','the oversized request has one settled receipt');
set local role authenticated;
select throws_ok($q$select private.sync_last_writers__get('sync_apply_probe',gen_random_uuid(),'label','null')$q$,
 '42501','Direct sync metadata access is not permitted','ordinary callers cannot read prior writer metadata');
select throws_ok($q$select private.sync_replaced_versions__cleanup()$q$,
 '42501',null,'ordinary callers cannot remove retained content');
reset role;

/** Exercises the exact caller check through a different PL/pgSQL caller. */
create function pg_temp.unexpected_caller() returns boolean language plpgsql as $$
declare settled boolean;
begin
  settled := private.sync_receipts__settle(gen_random_uuid(),repeat('1',64),'accepted');
  return settled;
end;
$$;
set local role authenticated;
select throws_ok($q$select pg_temp.unexpected_caller()$q$,
 '42501','Direct receipt helper access is not permitted','unexpected settlement callers are refused');
reset role;

-- A second writer may edit the sample. Ownership and ordinary SELECT stay
-- unchanged, so both people can verify the same replacement.
create policy probe_collaborators on public.sync_apply_probe for all to authenticated
 using (true) with check (true);
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100020-0000-4000-8000-000000000020","kind":"insert","data":{"label":"initial","amount":"1"}}]')->>'status',
 'accepted','the first field writer inserts both values');
select set_config('request.jwt.claims','{"sub":"d2000002-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100020-0000-4000-8000-000000000020","kind":"update","from":{"amount":"1"},"data":{"amount":"2"}}]')->>'status',
 'accepted','an unrelated field change commits independently');
set constraints all deferred;
select is(pg_temp.apply_probe('[
 {"table":"sync_apply_probe","key":"d2100020-0000-4000-8000-000000000020","kind":"update","from":{"label":"stale"},"data":{"label":"rolled-back"}},
 {"table":"sync_apply_probe","key":"d2100021-0000-4000-8000-000000000021","kind":"insert","data":{"label":"deferred-trigger"}}
]', 'd2900021-0000-4000-8000-000000000021')->>'reason',
 'constraint_violation','late constraint failure refuses a mixed batch');
reset role;
select is((select count(*) from private.sync_last_writers where operation_id='d2900021-0000-4000-8000-000000000021'),
 0::bigint,'late failure restores all field writers');
select is((select count(*) from public.sync_replaced_versions where operation_id='d2900021-0000-4000-8000-000000000021'),
 0::bigint,'late failure leaves no kept values');
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100020-0000-4000-8000-000000000020","kind":"update","from":{"label":"stale"},"data":{"label":"kept"}}]',
 'd2900022-0000-4000-8000-000000000022')->>'status',
 'accepted','a different writer can replace the label after the refusal');
select is((select previous_user_id from public.sync_replaced_versions where operation_id='d2900022-0000-4000-8000-000000000022'),
 'd2000001-0000-4000-8000-000000000001'::uuid,'editing the amount did not steal the previous label attribution');
select set_config('request.jwt.claims','{"sub":"d2000001-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is((select value from public.sync_replaced_versions where operation_id='d2900022-0000-4000-8000-000000000022'),
 '"initial"'::jsonb,'the earlier writer can also read the unreviewed value');
reset role;
select is(private.sync_replaced_versions__cleanup(),0::bigint,'unreviewed values do not expire');
set local role authenticated;
select is(pg_temp.apply_probe('[
 {"table":"sync_apply_probe","key":"d2100030-0000-4000-8000-000000000030","kind":"insert","data":{"label":"edited-parent"}},
 {"table":"sync_apply_probe","key":"d2100031-0000-4000-8000-000000000031","kind":"insert","data":{"label":"stable-child","parent_id":"d2100030-0000-4000-8000-000000000030"}}
]')->>'status','accepted','an unchanged child can be lost with an edited parent');
select is(pg_temp.apply_probe(jsonb_build_array(jsonb_build_object(
 'table','sync_apply_probe','kind','delete','key','d2100030-0000-4000-8000-000000000030',
 'from','{"label":"old-parent"}'::jsonb,'children',jsonb_build_array(jsonb_build_object(
   'table','sync_apply_probe','column','parent_id','columns','["id","label"]'::jsonb,'digest',
    (select encode(sha256(convert_to(jsonb_build_array(jsonb_build_object('id',p.id,'label',p.label))::text,'UTF8')),'hex')
     from public.sync_apply_probe p where id='d2100031-0000-4000-8000-000000000031')
 )))))->>'status','accepted','an edited parent is deleted even when the child digest matches');
reset role;
select is((select value->0->>'label' from public.sync_replaced_versions where row_id='d2100030-0000-4000-8000-000000000030'
 and field_name='children:sync_apply_probe:0'),'stable-child','a delete conflict preserves even unchanged children with their parent');

-- Removing an involved account erases the content and its operation receipts.
delete from auth.users where id='d2000002-0000-4000-8000-000000000002';
select is((select count(*) from public.sync_replaced_versions where operation_id='d2900022-0000-4000-8000-000000000022'),
 0::bigint,'erasure of the replacing account removes the kept value');
select is((select count(*) from private.sync_receipts where user_id='d2000002-0000-4000-8000-000000000002'),
 0::bigint,'operation receipts expire with the account');
create table public.sync_workspace_probe (
 id uuid primary key,
 workspace_id uuid not null,
 label text
);
grant select, insert, update, delete on public.sync_workspace_probe to authenticated;
insert into public.sync_workspace_probe values (
 'd2100041-0000-4000-8000-000000000041','d2100042-0000-4000-8000-000000000042','original'
);
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_workspace_probe","key":"d2100041-0000-4000-8000-000000000041","kind":"upsert",
 "data":{"label":"wrong workspace"}}]',gen_random_uuid(),
 '{"workspaceId":"d2100043-0000-4000-8000-000000000043"}')->>'reason',
 'unavailable','upsert cannot change a different workspace through the conflict action');
select is(pg_temp.apply_probe('[{"table":"sync_workspace_probe","key":"d2100041-0000-4000-8000-000000000041","kind":"update",
 "data":{"label":"missing workspace"}}]')->>'reason',
 'invalid_workspace','workspace edits require the operation workspace');
select is((select label from public.sync_workspace_probe),'original','mismatched operations preserve the original row');
reset role;

-- A strict delete needs only the projection the caller can read. The
-- column-scoped reader has the pull version grant and no UPDATE privilege.
create table public.sync_delete_probe (
  id uuid primary key,
  label text not null,
  internal_detail text not null
);
alter table public.sync_delete_probe enable row level security;
revoke all on public.sync_delete_probe from public, authenticated;
grant select(id,label,xmin), delete on public.sync_delete_probe to authenticated;
create policy probe_select on public.sync_delete_probe for select to authenticated using (true);
create policy probe_delete on public.sync_delete_probe for delete to authenticated using (label='remove');
insert into public.sync_delete_probe values
  ('d2100051-0000-4000-8000-000000000051','remove','internal'),
  ('d2100052-0000-4000-8000-000000000052','keep','internal'),
  ('d2100053-0000-4000-8000-000000000053','remove','internal');
set local role authenticated;
select ok(not has_any_column_privilege('public.sync_delete_probe','UPDATE')
  and not has_column_privilege('public.sync_delete_probe','internal_detail','SELECT')
  and has_column_privilege('public.sync_delete_probe','xmin','SELECT'),
  'the delete fixture has a limited readable projection and no update rights');
select is(pg_temp.apply_probe('[{
  "table":"sync_delete_probe","key":"d2100051-0000-4000-8000-000000000051",
  "kind":"delete","onlyIfUnchanged":true,
  "from":{"id":"d2100051-0000-4000-8000-000000000051","label":"remove"}
}]')->>'status','accepted','a current readable snapshot permits deletion without whole-table SELECT');
select is(pg_temp.apply_probe('[{
  "table":"sync_delete_probe","key":"d2100052-0000-4000-8000-000000000052",
  "kind":"delete","onlyIfUnchanged":true,
  "from":{"id":"d2100052-0000-4000-8000-000000000052","label":"keep"}
}]')->>'reason','unavailable','a policy-filtered delete does not claim the unchanged row changed');
select is(pg_temp.apply_probe('[{
  "table":"sync_delete_probe","key":"d2100053-0000-4000-8000-000000000053",
  "kind":"delete","from":{"label":"earlier"}
}]')->>'status','accepted','an ordinary overwrite also needs only readable columns');
select is((select array_agg(label) from public.sync_delete_probe),array['keep'],
  'only the permitted rows were deleted');
reset role;

-- The conflict action must honor the same limited column grants and UPDATE
-- policy as an ordinary upsert, including when the original row is hidden.
create table public.sync_upsert_probe (
  id uuid primary key,
  label text not null,
  internal_detail text not null default 'internal'
);
alter table public.sync_upsert_probe enable row level security;
revoke all on public.sync_upsert_probe from public, authenticated;
grant select(id,label,xmin), insert(id,label), update(label) on public.sync_upsert_probe to authenticated;
create policy probe_select on public.sync_upsert_probe for select to authenticated using (label<>'hidden');
create policy probe_insert on public.sync_upsert_probe for insert to authenticated with check (true);
create policy probe_update on public.sync_upsert_probe for update to authenticated using (label<>'locked');
insert into public.sync_upsert_probe(id,label) values
  ('d2100061-0000-4000-8000-000000000061','locked'),
  ('d2100062-0000-4000-8000-000000000062','hidden');
set local role authenticated;
select is(pg_temp.apply_probe('[{
  "table":"sync_upsert_probe","key":"d2100063-0000-4000-8000-000000000063",
  "kind":"upsert","data":{"label":"created"}
}]')->>'status','accepted','a limited writer can upsert an absent row');
select is(pg_temp.apply_probe('[{
  "table":"sync_upsert_probe","key":"d2100063-0000-4000-8000-000000000063",
  "kind":"upsert","from":{"label":"created"},"data":{"label":"updated"}
}]')->>'status','accepted','a limited writer can upsert a visible row');
select throws_ok($q$insert into public.sync_upsert_probe(id,label)
  values('d2100061-0000-4000-8000-000000000061','denied') on conflict(id) do update set label=excluded.label$q$,
  '42501',null,'ordinary upsert honors the UPDATE policy');
select is(pg_temp.apply_probe('[{
  "table":"sync_upsert_probe","key":"d2100061-0000-4000-8000-000000000061",
  "kind":"upsert","data":{"label":"denied"}
}]')->>'reason','forbidden','visible conflicting upsert honors the UPDATE policy');
select throws_ok($q$insert into public.sync_upsert_probe(id,label)
  values('d2100062-0000-4000-8000-000000000062','denied') on conflict(id) do update set label=excluded.label$q$,
  '42501',null,'ordinary upsert cannot change a hidden row');
select is(pg_temp.apply_probe('[{
  "table":"sync_upsert_probe","key":"d2100062-0000-4000-8000-000000000062",
  "kind":"upsert","data":{"label":"denied"}
}]')->>'reason','unavailable','a hidden conflict is unavailable without requesting a retry');
reset role;
select is((select array_agg(label order by id) from public.sync_upsert_probe),array['locked','hidden','updated'],
  'only the permitted conflict changed an existing row');
-- A person who may still read a record, but no longer change it, gets the
-- current record when an accepted request is sent again.
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_upsert_probe","key":"d2100064-0000-4000-8000-000000000064","kind":"insert","data":{"label":"accepted once"}}]',
 'd2900064-0000-4000-8000-000000000064')->>'status','accepted','the first delivery is accepted');
reset role;
revoke insert(id,label), update(label) on public.sync_upsert_probe from authenticated;
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_upsert_probe","key":"d2100064-0000-4000-8000-000000000064","kind":"insert","data":{"label":"accepted once"}}]',
 'd2900064-0000-4000-8000-000000000064')->'rows',
 '{"sync_upsert_probe":[{"id":"d2100064-0000-4000-8000-000000000064","label":"accepted once"}]}'::jsonb,
 'a replay returns readable rows after write access ends');
reset role;
revoke select(id,label,xmin) on public.sync_upsert_probe from authenticated;
set local role authenticated;
select is(pg_temp.apply_probe('[{"table":"sync_upsert_probe","key":"d2100064-0000-4000-8000-000000000064","kind":"insert","data":{"label":"accepted once"}}]',
 'd2900064-0000-4000-8000-000000000064')->'rows','{}'::jsonb,
 'a replay returns no rows after read access ends');

-- Two devices can review one kept version. The server keeps the first review,
-- so the second replaces nothing and adds no kept version of a kept version.
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100070-0000-4000-8000-000000000070","kind":"insert","data":{"label":"seen"}}]')->>'status',
 'accepted','a record to review exists');
select is(pg_temp.apply_probe('[{"table":"sync_apply_probe","key":"d2100070-0000-4000-8000-000000000070","kind":"update","from":{"label":"stale"},"data":{"label":"later"}}]',
 'd2900070-0000-4000-8000-000000000070')->>'status','accepted','its label is replaced');
create function pg_temp.review_kept_version(stamp text) returns text language sql as $$
  select pg_temp.apply_probe(jsonb_build_array(jsonb_build_object(
    'table','sync_replaced_versions','key',v.id,'kind','update',
    'from','{"reviewed_at":null}'::jsonb,'data',jsonb_build_object('reviewed_at',stamp))))->>'status'
  from public.sync_replaced_versions v where v.operation_id='d2900070-0000-4000-8000-000000000070';
$$;
select is(pg_temp.review_kept_version('2030-01-01T00:00:00Z'),'accepted','the first review is accepted');
select is(pg_temp.review_kept_version('2031-01-01T00:00:00Z'),'accepted','a second review is accepted');
reset role;
select is((select count(*) from public.sync_replaced_versions where table_id='sync_replaced_versions'),
 0::bigint,'repeated reviews keep no version of the review time');
select * from finish();
rollback;
