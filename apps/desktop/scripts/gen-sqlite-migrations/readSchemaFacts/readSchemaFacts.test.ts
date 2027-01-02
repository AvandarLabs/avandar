import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readSchemaFacts } from "./readSchemaFacts";

it("keeps read-only grants, column update grants and generated columns", () => {
  const facts = readSchemaFacts(
    ["10.data_catalog_drives.sql", "21.comments.sql", "10.dashboards.sql"].map(
      (name) => {
        return readFileSync(
          new URL(`../../../../../supabase/schemas/${name}`, import.meta.url),
          "utf8",
        );
      },
    ),
  );
  expect(
    facts.tables.find((table) => {
      return table.name === "data_catalog_drives";
    })?.grants,
  ).toMatchObject({ insert: [], update: [], delete: false });
  expect(
    facts.tables.find((table) => {
      return table.name === "comments";
    })?.grants.update,
  ).toEqual(["body", "body_schema_version", "body_text", "deleted_at"]);
  expect(
    facts.tables
      .find((table) => {
        return table.name === "dashboards";
      })
      ?.columns.find((column) => {
        return column.name === "is_public";
      })?.generatedSql,
  ).toContain("visibility");
});

it("retains the now() expression and cascading composite foreign key", () => {
  const [table] = readSchemaFacts([
    `create table public.child (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, parent_id uuid not null, created_at timestamptz not null default now(), owner_id uuid default auth.uid(), name text default 'a,b', foreign key (workspace_id, parent_id) references public.parent (workspace_id, id) on delete cascade); grant select, insert on public.child to authenticated;`,
  ]).tables;
  expect(
    table?.columns.find((column) => {
      return column.name === "created_at";
    })?.defaultSql,
  ).toBe("now()");
  expect(table?.foreignKeys).toEqual([
    {
      columns: ["workspace_id", "parent_id"],
      schema: "public",
      table: "parent",
      references: ["workspace_id", "id"],
      onDelete: "cascade",
      onUpdate: "no action",
    },
  ]);
  expect(table?.grants.update).toEqual([]);
});

it("names the change time of a table only if the shared trigger writes it", () => {
  const withTrigger = ({
    name,
    trigger,
  }: Readonly<{ name: string; trigger: string }>): string => {
    return `create table public.${name} (id uuid primary key, updated_at timestamptz not null default now()); ${trigger}`;
  };
  const { tables } = readSchemaFacts([
    withTrigger({
      name: "labels",
      trigger: `create trigger tr__labels__set_updated_at before
       update on public.labels for each row
       execute function public.util__set_updated_at ();`,
    }),
    withTrigger({
      name: "folders",
      trigger: `create trigger tr__folders__set_folder_time before insert or update on public.folders for each row execute function public.folders__set_time ();`,
    }),
    withTrigger({ name: "plans", trigger: "" }),
    "create table public.links (id uuid primary key);",
  ]);
  expect(
    tables.map(({ name, changeTimeColumn }) => {
      return [name, changeTimeColumn];
    }),
  ).toEqual([
    ["folders", null],
    ["labels", "updated_at"],
    ["links", null],
    ["plans", null],
  ]);
});

it("applies revocations after table and column grants", () => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text); grant select, insert, update on public.labels to authenticated; revoke update on public.labels from authenticated; grant update (label) on public.labels to authenticated;`,
  ]).tables;
  expect(table?.grants).toEqual({
    select: ["id", "label"],
    insert: ["id", "label"],
    update: ["label"],
    delete: false,
  });
});

it.each([
  "authenticated RESTRICT",
  '"authenticated"',
  'anon, "authenticated" restrict',
])("removes the UPDATE permission revoked from %s", (roles) => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text);
       grant update on public.labels to authenticated;
       revoke update on public.labels from ${roles};`,
  ]).tables;
  expect(table?.grants.update).toEqual([]);
});

it("applies RESTRICT revokes with unquoted uppercase identifiers", () => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text);
     grant update on public.labels to authenticated;
     REVOKE UPDATE ON TABLE PUBLIC.LABELS FROM AUTHENTICATED RESTRICT;`,
  ]).tables;
  expect(table?.grants.update).toEqual([]);
});

it("grants only the columns assigned to the exact quoted authenticated role", () => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text);
     grant update (id) on public.labels to "AUTHENTICATED";
     grant update (label) on public.labels to "authenticated";`,
  ]).tables;
  expect(table?.grants.update).toEqual(["label"]);
});

it('combines grants to "public" and authenticated while ignoring "PUBLIC"', () => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text);
     grant update (id) on public.labels to "public";
     grant update (label) on public.labels to authenticated;
     grant delete on public.labels to "PUBLIC";`,
  ]).tables;
  expect(table?.grants).toMatchObject({
    update: ["id", "label"],
    delete: false,
  });
});

it('revoking from "public" removes PUBLIC access and keeps the authenticated grant', () => {
  const [table] = readSchemaFacts([
    `create table public.labels (id uuid primary key, label text);
     grant update on public.labels to PUBLIC;
     grant update (label) on public.labels to authenticated;
     revoke update on public.labels from "public" restrict;`,
  ]).tables;
  expect(table?.grants.update).toEqual(["label"]);
});

it.each([
  "grant update on public.labels to authenticated granted by postgres",
  "revoke update on public.labels from authenticated granted by postgres",
])("rejects unsupported grantee syntax in %s", (statement) => {
  expect(() => {
    return readSchemaFacts([
      `create table public.labels (id uuid primary key);
       ${statement};`,
    ]);
  }).toThrow(/Unreadable.*labels.*[Tt]each.*grantee/);
});

it.each(["PUBLIC", "authenticated"])(
  "keeps independent table and column grants after revocation from %s",
  (grantee) => {
    const [table] = readSchemaFacts([
      `create table public.labels (id uuid primary key, label text);
       grant select, delete, update (label) on public.labels to PUBLIC, authenticated;
       grant update (id) on public.labels to ${grantee};
       revoke select, delete, update (label, id) on public.labels from ${grantee};`,
    ]).tables;
    expect(table?.grants).toEqual({
      select: ["id", "label"],
      insert: [],
      update: ["label"],
      delete: true,
    });
  },
);

it.each([
  ["PUBLIC", "authenticated"],
  ["authenticated", "PUBLIC"],
])(
  "a table revoke from %s leaves only the column grant to %s",
  (revoked, retained) => {
    const [table] = readSchemaFacts([
      `create table public.labels (id uuid primary key, label text);
       grant update, update (id) on public.labels to ${revoked};
       grant update (label) on public.labels to ${retained};
       revoke update on public.labels from ${revoked};`,
    ]).tables;
    expect(table?.grants.update).toEqual(["label"]);
  },
);

it("rejects an unreadable authenticated grant", () => {
  expect(() => {
    return readSchemaFacts([
      "create table public.labels (id uuid primary key); grant mystery on public.labels to authenticated;",
    ]);
  }).toThrow(/Unreadable.*grant/);
});
