import { randomUUID } from "node:crypto";
import {
  fixtureId,
  ids,
  roles,
  scopes,
  userId,
  workspaceId,
} from "./fixture.mjs";

/**
 * Fresh writable rows, in parent order. Real grants below decide which
 * actions to compare, including column-only writes and read-only children.
 */
async function writeFixtures(sql) {
  const owner = ids.get(userId(roles.owner));
  const profile = fixtureId("c2300001-0000-4000-8000-000000000001");
  const dataset = fixtureId("c2450001-0000-4000-8000-000000000001");
  const key = (name) => fixtureId(`write-${name}`);
  const member = key("new-member");
  const listing = key("listing");
  const connection = key("connection");
  const account = key("sheet-account");
  // Only a foreign-key target. No connection leaves this local transaction.
  await sql`insert into public.tokens__google
    (user_id,expiry_date,google_account_id,google_email,access_token,refresh_token,scope)
    values (${owner},now(),${account},'local@test.dev','','','')`;
  await sql`insert into auth.users(id, email, aud, role)
    values (${member}, ${`sync-${member}@test.dev`}, 'authenticated', 'authenticated')`;
  await sql`insert into public.connections(id,workspace_id,connection_type,name)
    values (${connection},${workspaceId},'postgres','Test')`;
  await sql`insert into public.data_catalog_listings
    (id, display_name, organization1_name, access_kind, api_service,
      api_base_url, external_dataset_id, api_resource_id, api_resource_format,
      date_column_type_last_verified)
    values (${listing},'Example','Fixture','api_resource','socrata',
      'https://catalog.invalid',${listing},'r1','CSV',now())`;
  const owned = { owner_id: owner, owner_profile_id: profile };
  const attribute = {
    concept_id: key("concepts"),
    mapping_type: "dataset_column",
    is_label: false,
    is_identifier: false,
    is_array: false,
    allow_manual_edit: false,
    data_type: "varchar",
  };
  const fixtures = new Map();
  const add = (table, data, edit) => {
    const { scope } = scopes.get(table);
    const row = {
      id: key(table),
      ...data,
      ...(scope.column && !scope.through ? { workspace_id: workspaceId } : {}),
    };
    fixtures.set(table, { row, edit });
  };
  add(
    "workspaces",
    { owner_id: owner, name: "Example", slug: `sync-${randomUUID()}` },
    { name: "Changed" },
  );
  add("role_groups", { name: "Extra" }, { name: "Custom" });
  add(
    "role_group_app_roles",
    {
      role_group_id: key("role_groups"),
      app: "case_types",
      role: "viewer",
    },
    { role: "editor" },
  );
  add("user_groups", { name: "Extra", color: "red" }, { color: "green" });
  add("user_group_memberships", {
    user_group_id: key("user_groups"),
    user_id: owner,
  });
  add(
    "workspace_memberships",
    { user_id: member },
    { role_group_id: key("role_groups") },
  );
  add(
    "user_profiles",
    {
      membership_id: key("workspace_memberships"),
      user_id: member,
      full_name: "New",
      display_name: "New",
    },
    { display_name: "Changed" },
  );
  add(
    "workspace_invites",
    {
      invited_by: ids.get(userId(roles.admin)),
      email: "invited@test.dev",
      role: "member",
      invite_status: "pending",
    },
    { role: "admin" },
  );
  add(
    "user_nux_progress",
    { user_id: owner, tutorial_key: "sample" },
    { status: "in_progress" },
  );
  add(
    "resource_shares",
    {
      resource_type: "dataset",
      resource_id: dataset,
      principal_type: "user",
      principal_id: ids.get(userId(roles.viewer)),
      role: "viewer",
    },
    { role: "editor" },
  );
  for (const table of ["dashboards", "maps"]) {
    add(
      table,
      { ...owned, name: "Example", slug: randomUUID(), config: {} },
      { name: "Edited" },
    );
  }
  for (const table of ["data_dictionaries", "crosswalks"]) {
    add(table, { ...owned, name: "Example" }, { name: "Edited" });
  }
  add(
    "datasets",
    { ...owned, name: "Example", source_type: "csv_file" },
    { name: "Edited" },
  );
  add(
    "dataset_columns",
    {
      dataset_id: dataset,
      name: "Code",
      original_name: "Code",
      column_idx: 0,
      original_data_type: "text",
      data_type: "varchar",
      detected_data_type: "VARCHAR",
    },
    { description: "Edited" },
  );
  for (const [type, data, edit] of [
    ["csv_file", { size_in_bytes: "42", delimiter: "," }, { delimiter: "|" }],
    ["xlsx_file", { size_in_bytes: "42" }, { sheet_name: "Edited" }],
    [
      "pdf_file",
      { size_in_bytes: "42", regions: [], fingerprint: {} },
      { has_original_file: true },
    ],
    [
      "google_sheets",
      { google_account_id: account, google_document_id: "doc" },
      { rows_to_skip: 1 },
    ],
    [
      "open_data",
      { catalog_listing_id: listing },
      { catalog_listing_id: listing },
    ],
    [
      "postgres_table",
      {
        connection_id: connection,
        schema_name: "public",
        table_name: "example",
        relation_kind: "table",
      },
    ],
    ["virtual", { raw_sql: "select 1" }, { raw_sql: "select 2" }],
  ]) {
    const datasetId = randomUUID();
    await sql`insert into public.datasets (id,workspace_id,owner_id,owner_profile_id,name,source_type)
      values (${datasetId},${workspaceId},${owner},${profile},${type},${type})`;
    add(`datasets__${type}`, { dataset_id: datasetId, ...data }, edit);
  }
  add(
    "concepts",
    {
      owner_id: owner,
      name: "Example",
      default_status_id: key("default-status"),
      allow_manual_creation: true,
    },
    { name: "Edited" },
  );
  add(
    "concept_statuses",
    {
      concept_id: key("concepts"),
      name: "Next",
      color: "#ff0000",
      position: 1,
    },
    { name: "Updated" },
  );
  add(
    "concept_attributes",
    { ...attribute, is_label: true, is_identifier: true, name: "Attribute" },
    { name: "Edited" },
  );
  add(
    "attribute_mappings__dataset_column",
    {
      concept_attribute_id: key("concept_attributes"),
      dataset_id: dataset,
      dataset_column_id: key("dataset_columns"),
    },
    { value_picker_rule_type: "first" },
  );
  add(
    "attribute_mappings__manual_entry",
    {
      concept_attribute_id: key("manual-attribute"),
    },
    { concept_attribute_id: key("second-manual-attribute") },
  );
  add(
    "individuals",
    {
      concept_id: key("concepts"),
      status_id: key("default-status"),
      name: "Example",
      external_id: "test",
    },
    { name: "Edited" },
  );
  add(
    "comments",
    {
      author_user_id: owner,
      individual_id: key("individuals"),
      body: { type: "doc" },
      body_text: "Example",
    },
    { body_text: "Edited" },
  );
  add(
    "comment_reactions",
    {
      comment_id: key("comments"),
      user_id: owner,
      kind: "like",
    },
    { kind: "celebrate" },
  );
  add(
    "plugin_installations",
    {
      plugin_id: "test.example",
      installed_version: "1.0.0",
      installed_by: owner,
    },
    { is_enabled: false },
  );
  add("plugin_content_imports", {
    plugin_id: "test.example",
    content_id: "example",
    dataset_id: dataset,
    imported_by: owner,
  });
  add(
    "plugin_data_slot_bindings",
    {
      installation_id: key("plugin_installations"),
      slot_id: "example",
      source_type: "dataset",
      dataset_id: dataset,
    },
    { attribute_map: { code: "id" } },
  );
  add(
    "sync_replaced_versions",
    {
      table_id: "individuals",
      row_id: key("individuals"),
      field_name: "name",
      value: "Before",
      replacing_user_id: owner,
      operation_id: randomUUID(),
    },
    { reviewed_at: "2000-01-01T00:00:00Z" },
  );
  // The default status and case type reference each other.
  fixtures.get("concepts").companion = {
    table: "concept_statuses",
    key: key("default-status"),
    kind: "insert",
    data: {
      id: key("default-status"),
      workspace_id: workspaceId,
      concept_id: key("concepts"),
      name: "First",
      color: "#00ff00",
      position: 0,
    },
  };
  fixtures.get("concept_attributes").extraRows = [
    "manual-attribute",
    "second-manual-attribute",
  ].map((name) => ({
    ...attribute,
    id: key(name),
    name,
    workspace_id: workspaceId,
    mapping_type: "manual_entry",
  }));
  return fixtures;
}

export { writeFixtures };
