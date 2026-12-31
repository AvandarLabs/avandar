\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

-- These tests issue SQL deletes as the Storage API does.
set local storage.allow_delete_query to 'true';

select plan(57);

select is(
  public.util__data_page_picture_page_id (
    'dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg'
  ),
  'dd005002-0000-4000-8000-000000000002'::uuid,
  'a draft picture belongs to the page named in its path'
);

select is(
  (select public from storage.buckets where id = 'data-page-pictures'),
  false,
  'draft pictures are stored in a private bucket'
);

select is(
  (select file_size_limit from storage.buckets where id = 'data-page-pictures'),
  10485760::bigint,
  'a draft picture is limited to 10 MiB'
);

select is(
  (select allowed_mime_types from storage.buckets where id = 'data-page-pictures'),
  array['image/png', 'image/jpeg', 'image/webp'],
  'the bucket accepts PNG, JPEG, and WebP'
);

insert into auth.users (id, email, aud, role)
values
  ('dd000001-0000-4000-8000-000000000001'::uuid, 'dd_owner@test.dev', 'authenticated', 'authenticated'),
  ('dd000002-0000-4000-8000-000000000002'::uuid, 'dd_admin@test.dev', 'authenticated', 'authenticated'),
  ('dd000003-0000-4000-8000-000000000003'::uuid, 'dd_viewer_share@test.dev', 'authenticated', 'authenticated'),
  ('dd000004-0000-4000-8000-000000000004'::uuid, 'dd_editor_share@test.dev', 'authenticated', 'authenticated'),
  ('dd000005-0000-4000-8000-000000000005'::uuid, 'dd_app_viewer@test.dev', 'authenticated', 'authenticated'),
  ('dd000006-0000-4000-8000-000000000006'::uuid, 'dd_app_admin@test.dev', 'authenticated', 'authenticated'),
  ('dd000008-0000-4000-8000-000000000008'::uuid, 'dd_app_editor@test.dev', 'authenticated', 'authenticated'),
  ('dd000009-0000-4000-8000-000000000009'::uuid, 'dd_other_workspace@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values (
  'dd001001-0000-4000-8000-000000000001'::uuid,
  'dd000001-0000-4000-8000-000000000001'::uuid,
  'dd workspace',
  'dd-draft-visibility-ws'
),
  ('dd001002-0000-4000-8000-000000000002'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, 'dd other workspace', 'dd-other-workspace');

insert into public.role_groups (id, workspace_id, name, is_builtin)
values
  ('dd00cf01-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd settings admins', false),
  ('dd00cf02-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app viewers', false),
  ('dd00cf03-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app admins', false),
  ('dd00cf08-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app editors', false);

insert into public.role_group_app_roles (role_group_id, app, role)
values
  ('dd00cf01-0000-4000-8000-000000000001'::uuid, 'settings'::public.app_type, 'admin'::public.role_level),
  ('dd00cf02-0000-4000-8000-000000000002'::uuid, 'data_pages'::public.app_type, 'viewer'::public.role_level),
  ('dd00cf03-0000-4000-8000-000000000003'::uuid, 'data_pages'::public.app_type, 'admin'::public.role_level),
  ('dd00cf08-0000-4000-8000-000000000008'::uuid, 'data_pages'::public.app_type, 'editor'::public.role_level);

insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id)
values
  ('dd002001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd00cf02-0000-4000-8000-000000000002'::uuid),
  ('dd002002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000002-0000-4000-8000-000000000002'::uuid, 'dd00cf01-0000-4000-8000-000000000001'::uuid),
  ('dd002003-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000003-0000-4000-8000-000000000003'::uuid, null),
  ('dd002004-0000-4000-8000-000000000004'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000004-0000-4000-8000-000000000004'::uuid, null),
  ('dd002005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000005-0000-4000-8000-000000000005'::uuid, 'dd00cf02-0000-4000-8000-000000000002'::uuid),
  ('dd002006-0000-4000-8000-000000000006'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000006-0000-4000-8000-000000000006'::uuid, 'dd00cf03-0000-4000-8000-000000000003'::uuid),
  ('dd002008-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000008-0000-4000-8000-000000000008'::uuid, 'dd00cf08-0000-4000-8000-000000000008'::uuid),
  ('dd002009-0000-4000-8000-000000000009'::uuid, 'dd001002-0000-4000-8000-000000000002'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, null);

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('dd003001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002001-0000-4000-8000-000000000001'::uuid, 'DD Owner', 'DD Owner'),
  ('dd003002-0000-4000-8000-000000000002'::uuid, 'dd000002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002002-0000-4000-8000-000000000002'::uuid, 'DD Admin', 'DD Admin'),
  ('dd003003-0000-4000-8000-000000000003'::uuid, 'dd000003-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002003-0000-4000-8000-000000000003'::uuid, 'DD Viewer Share', 'DD Viewer Share'),
  ('dd003004-0000-4000-8000-000000000004'::uuid, 'dd000004-0000-4000-8000-000000000004'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002004-0000-4000-8000-000000000004'::uuid, 'DD Editor Share', 'DD Editor Share'),
  ('dd003005-0000-4000-8000-000000000005'::uuid, 'dd000005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002005-0000-4000-8000-000000000005'::uuid, 'DD App Viewer', 'DD App Viewer'),
  ('dd003006-0000-4000-8000-000000000006'::uuid, 'dd000006-0000-4000-8000-000000000006'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002006-0000-4000-8000-000000000006'::uuid, 'DD App Admin', 'DD App Admin'),
  ('dd003008-0000-4000-8000-000000000008'::uuid, 'dd000008-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002008-0000-4000-8000-000000000008'::uuid, 'DD App Editor', 'DD App Editor'),
  ('dd003009-0000-4000-8000-000000000009'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, 'dd001002-0000-4000-8000-000000000002'::uuid, 'dd002009-0000-4000-8000-000000000009'::uuid, 'DD Other Workspace', 'DD Other Workspace');

insert into public.data_pages (
  id, workspace_id, owner_id, owner_profile_id, name, config, is_restricted,
  visibility, snapshot_revision
)
values
  ('dd005001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd draft viewer share', '{}'::jsonb, false, 'draft', null),
  ('dd005002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd draft editor share', '{"content": [], "root": {}}'::jsonb, false, 'draft', null),
  ('dd005005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd public', '{}'::jsonb, false, 'public', 'dd006005-0000-4000-8000-000000000005'::uuid);

insert into public.resource_shares (
  id, workspace_id, resource_type, resource_id, principal_type, principal_id, role
)
values
  ('dd004001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'data_page'::public.resource_type, 'dd005001-0000-4000-8000-000000000001'::uuid, 'user'::public.share_principal_type, 'dd000003-0000-4000-8000-000000000003'::uuid, 'viewer'::public.role_level),
  ('dd004002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'data_page'::public.resource_type, 'dd005002-0000-4000-8000-000000000002'::uuid, 'user'::public.share_principal_type, 'dd000004-0000-4000-8000-000000000004'::uuid, 'editor'::public.role_level);

insert into storage.objects (bucket_id, name, owner)
values
  ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0001-0000-4000-8000-000000000001.jpg', 'dd000001-0000-4000-8000-000000000001'),
  ('data-page-pictures', 'dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg', 'dd000001-0000-4000-8000-000000000001'),
  ('data-page-pictures', 'dd005005-0000-4000-8000-000000000005/dd0a0001-0000-4000-8000-000000000001.jpg', 'dd000001-0000-4000-8000-000000000001');

-- Even when the page is public, its draft pictures require draft access.
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000003-0000-4000-8000-000000000003"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'a viewer by share cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'a viewer by share cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'a viewer by share cannot delete any draft pictures'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000005-0000-4000-8000-000000000005"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'an app viewer cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'an app viewer cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'an app viewer cannot delete any draft pictures'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000008-0000-4000-8000-000000000008"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'an unshared app editor cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'an unshared app editor cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'an unshared app editor cannot delete any draft pictures'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000006-0000-4000-8000-000000000006"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'an unshared app admin cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'an unshared app admin cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'an unshared app admin cannot delete any draft pictures'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000009-0000-4000-8000-000000000009"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'a member of another workspace cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'a member of another workspace cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'a member of another workspace cannot delete any draft pictures'
);

set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';

select is_empty(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  'an anonymous visitor cannot read any draft pictures'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    page_id || '/dd0a0002-0000-4000-8000-000000000002.webp'
  ),
  '42501', null,
  'an anonymous visitor cannot add a draft picture to ' || page_label
)
from (values
  ('dd005001-0000-4000-8000-000000000001', 'the viewer-shared page'),
  ('dd005002-0000-4000-8000-000000000002', 'the editor-shared page'),
  ('dd005005-0000-4000-8000-000000000005', 'the public page')
) as pages(page_id, page_label);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'an anonymous visitor cannot delete any draft pictures'
);

-- The shared editor can work with pictures only on the page they can edit.
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000004-0000-4000-8000-000000000004"}';

select results_eq(
  $$select name from storage.objects
    where bucket_id = 'data-page-pictures' and name like '%/dd0a0001-0000-4000-8000-000000000001.jpg'$$,
  array['dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg'],
  'an editor by share can read the picture of the page they can edit'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005002-0000-4000-8000-000000000002/dd0a0002-0000-4000-8000-000000000002.png')$$,
  'an editor by share can add a PNG to the shared page'
);

select results_eq(
  $$update storage.objects set metadata = '{"replaced": true}'::jsonb
    where bucket_id = 'data-page-pictures' and name = 'dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array[]::text[],
  'an editor by share cannot overwrite an existing picture'
);

select throws_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('data-page-pictures', %L)$$,
    object_name
  ),
  '42501', null, test_description
)
from (values
  ('dd005002-0000-4000-8000-000000000002/photo.jpg', 'a draft picture file id must be a UUID'),
  ('dd005002-0000-4000-8000-000000000002/dd0a0002-0000-4000-8000-000000000002.gif', 'a GIF name is refused'),
  ('dd005002-0000-4000-8000-000000000002/dd0a0002-0000-4000-8000-000000000002.svg', 'an SVG name is refused'),
  ('dd005002-0000-4000-8000-000000000002/x/dd0a0002-0000-4000-8000-000000000002.jpg', 'an extra folder is refused'),
  ('DD005002-0000-4000-8000-000000000002/dd0a0002-0000-4000-8000-000000000002.jpg', 'an uppercase page id is refused'),
  ('dd0a0002-0000-4000-8000-000000000002.jpg', 'a name without a page folder is refused')
) as invalid_names(object_name, test_description);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array['dd005002-0000-4000-8000-000000000002/dd0a0001-0000-4000-8000-000000000001.jpg'],
  'an editor by share can delete a picture uploaded by the page owner'
);

set local "request.jwt.claims" to '{"sub":"dd000001-0000-4000-8000-000000000001"}';

select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005001-0000-4000-8000-000000000001/dd0a0001-0000-4000-8000-000000000001.jpg'),
  1,
  'the owner can read the page picture'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg')$$,
  'the owner can add a picture to the page'
);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005001-0000-4000-8000-000000000001/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array['dd005001-0000-4000-8000-000000000001/dd0a0001-0000-4000-8000-000000000001.jpg'],
  'the owner can delete a picture of the page'
);

set local "request.jwt.claims" to '{"sub":"dd000002-0000-4000-8000-000000000002"}';

select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005005-0000-4000-8000-000000000005/dd0a0001-0000-4000-8000-000000000001.jpg'),
  1,
  'a settings admin can read the page picture'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005005-0000-4000-8000-000000000005/dd0a0002-0000-4000-8000-000000000002.webp')$$,
  'a settings admin can add a picture to the page'
);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005005-0000-4000-8000-000000000005/dd0a0001-0000-4000-8000-000000000001.jpg'
    returning name$$,
  array['dd005005-0000-4000-8000-000000000005/dd0a0001-0000-4000-8000-000000000001.jpg'],
  'a settings admin can delete a picture of the page'
);

reset role;

update public.data_pages
set
  snapshot_transition_kind = 'publish',
  snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_visibility = visibility,
  snapshot_transition_target_visibility = 'workspace'
where id = 'dd005002-0000-4000-8000-000000000002';

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000004-0000-4000-8000-000000000004"}';

select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005002-0000-4000-8000-000000000002/dd0a0003-0000-4000-8000-000000000003.png')$$,
  'an editor can add a draft picture during publication'
);

reset role;

insert into public.data_pages__drafts (data_page_id, document, revision)
values (
  'dd005001-0000-4000-8000-000000000001',
  '{"header":{"logo":{"picture":{"fileId":"dd0a0002-0000-4000-8000-000000000002.jpg"}}}}',
  1
);
insert into storage.objects (bucket_id, name)
values ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0003-0000-4000-8000-000000000003.jpg');

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000001-0000-4000-8000-000000000001"}';

-- Storage deletes physical bytes for the rows returned by this query.
select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name in (
      'dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg',
      'dd005001-0000-4000-8000-000000000001/dd0a0003-0000-4000-8000-000000000003.jpg'
    )
    returning name$$,
  array['dd005001-0000-4000-8000-000000000001/dd0a0003-0000-4000-8000-000000000003.jpg'],
  'a picture cleanup batch keeps the current draft file and removes an unreferenced one'
);

reset role;

-- Keep the claim assertions independent of the earlier cleanup batch.
insert into storage.objects (bucket_id, name)
values ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg')
on conflict (bucket_id, name) do nothing;

-- A delete claim leaves the owner able to clean up the page's pictures.
update public.data_pages
set
  snapshot_transition_kind = 'delete',
  snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_visibility = visibility
where id = 'dd005001-0000-4000-8000-000000000001';

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dd000001-0000-4000-8000-000000000001"}';

select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg'),
  1,
  'the owner can list a picture while the page has a delete claim'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0003-0000-4000-8000-000000000003.jpg')$$,
  '42501', null,
  'the owner cannot add a picture while the page has a delete claim'
);

select results_eq(
  $$delete from storage.objects
    where bucket_id = 'data-page-pictures' and name = 'dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg'
    returning name$$,
  array['dd005001-0000-4000-8000-000000000001/dd0a0002-0000-4000-8000-000000000002.jpg'],
  'the owner can delete a referenced picture while the page has a delete claim'
);

set local role service_role;

select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005001-0000-4000-8000-000000000001/dd0a0003-0000-4000-8000-000000000003.jpg')
    on conflict (bucket_id, name) do update set metadata = excluded.metadata$$,
  '42501', null,
  'the privileged picture write is refused on a delete-claimed page'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('data-page-pictures', 'dd005099-0000-4000-8000-000000000099/dd0a0003-0000-4000-8000-000000000003.jpg')$$,
  '42501', null,
  'the privileged picture write is refused when the page does not exist'
);

reset role;

select * from finish();

rollback;
