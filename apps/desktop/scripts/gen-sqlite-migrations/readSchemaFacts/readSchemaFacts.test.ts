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

it("keeps defaults and composite foreign keys without evaluating them", () => {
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

it("rejects an unreadable authenticated grant", () => {
  expect(() => {
    return readSchemaFacts([
      "create table public.labels (id uuid primary key); grant mystery on public.labels to authenticated;",
    ]);
  }).toThrow(/Unreadable.*grant/);
});
