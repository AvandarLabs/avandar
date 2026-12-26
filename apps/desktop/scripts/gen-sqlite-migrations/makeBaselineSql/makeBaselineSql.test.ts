import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { makeBaselineSql } from "./makeBaselineSql";

const SCHEMA_FILES = [
  `
    create type public.items__kind as enum('a', 'b');

    create table public.items (
      id uuid primary key default gen_random_uuid(),
      owner_id uuid not null default auth.uid () references auth.users (id),
      kind public.items__kind not null default 'a'::public.items__kind,
      name text not null check (name <> ''),
      tags text[] not null default '{}'::text[],
      meta jsonb not null default '{}'::jsonb,
      is_live boolean not null default true,
      is_a boolean generated always as (kind = 'a'::public.items__kind) stored not null,
      search tsvector generated always as (to_tsvector('english', name)) stored,
      note text not null default E'\\n',
      created_at timestamptz not null default now(),
      constraint items__id_owner_key unique (id, owner_id),
      unique (name),
      constraint items__meta_object check (jsonb_typeof(meta) = 'object')
    );

    alter table public.items enable row level security;

    create unique index items__name_when_a on public.items using btree (lower(name))
    where
      kind = 'a'::public.items__kind;

    create index items__tags on public.items using gin (tags);
    create index items__created on public.items (created_at desc nulls last);
  `,
  `
    create table if not exists item_children (
      id uuid primary key,
      item_id uuid not null unique references public.items (id) on update cascade on delete cascade,
      foreign key (item_id, id) references public.items (id, owner_id) on delete set null (item_id)
    );

    alter table public.item_children
    add constraint item_children__self_fkey foreign key (id) references public.item_children (id)
      deferrable initially deferred;

    create table public.server_only (id uuid primary key, total tsquery);
    alter table public.server_only alter column total set not null;
    create table private.hidden (domain text primary key);
  `,
];

const OPTIONS = {
  schemaFiles: SCHEMA_FILES,
  syncableTables: ["items", "item_children"],
  excludedTables: ["server_only"],
};

function _openBaselineDatabase(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  database.exec("pragma foreign_keys = on;");
  database.exec(makeBaselineSql(OPTIONS));
  return database;
}

function _readSchemaNames(
  options: Readonly<{ database: DatabaseSync; type: "table" | "index" }>,
): string[] {
  const { database, type } = options;
  return database
    .prepare(
      `select name from sqlite_master
       where type = ? and name not like 'sqlite_%'
       order by name`,
    )
    .all(type)
    .map((row) => {
      return String(row.name);
    });
}

function _readColumns(
  database: DatabaseSync,
): Record<string, { type: string; default: unknown; notNull: boolean }> {
  return Object.fromEntries(
    database
      .prepare(`pragma table_xinfo("items")`)
      .all()
      .map((column) => {
        return [
          String(column.name),
          {
            type: String(column.type),
            default: column.dflt_value,
            notNull: column.notnull === 1,
          },
        ];
      }),
  );
}

describe("makeBaselineSql", () => {
  it("creates the mirrored tables and no excluded or private table", () => {
    const database = _openBaselineDatabase();

    expect(_readSchemaNames({ database, type: "table" })).toEqual([
      "item_children",
      "items",
    ]);
  });

  it("keeps no foreign key or check constraint", () => {
    const database = _openBaselineDatabase();

    database.exec(
      `insert into item_children (id, item_id) values ('c', 'missing')`,
    );
    database.exec(`insert into items (id, owner_id, name) values ('1','u','')`);

    expect(makeBaselineSql(OPTIONS)).not.toMatch(
      /references|foreign key|check/i,
    );
  });

  it("stores ids, enums, arrays and booleans in SQLite column types", () => {
    const columns = _readColumns(_openBaselineDatabase());

    expect(columns.id).toEqual({ type: "UUID", default: null, notNull: true });
    expect(columns.kind?.type).toBe("TEXT");
    expect(columns.tags?.type).toBe("TEXT");
    expect(columns.is_live?.type).toBe("INTEGER");
    expect(columns.meta?.type).toBe("JSONB");
  });

  it("keeps the defaults SQLite can evaluate and drops function defaults", () => {
    const columns = _readColumns(_openBaselineDatabase());

    expect(columns.owner_id?.default).toBeNull();
    expect(columns.kind?.default).toBe("'a'");
    expect(columns.tags?.default).toBe("'[]'");
    expect(columns.meta?.default).toBe("'{}'");
    expect(columns.is_live?.default).toBe("TRUE");
    expect(columns.note?.default).toBe("'\n'");
    expect(columns.created_at?.default).toBe("CURRENT_TIMESTAMP");
  });

  it("computes a generated column from the other columns of the row", () => {
    const database = _openBaselineDatabase();
    database.exec(
      `insert into items (id, owner_id, name) values ('1', 'u', 'x')`,
    );
    database.exec(
      `insert into items (id, owner_id, name, kind)
       values ('2', 'u', 'y', 'b')`,
    );

    const rows = database.prepare("select is_a from items order by id").all();

    expect(
      rows.map((row) => {
        return row.is_a;
      }),
    ).toEqual([1, 0]);
  });

  it("leaves out tsvector columns", () => {
    expect(_readColumns(_openBaselineDatabase())).not.toHaveProperty("search");
  });

  it("names the index behind each unique constraint as Postgres does", () => {
    const database = _openBaselineDatabase();

    expect(_readSchemaNames({ database, type: "index" })).toEqual([
      "item_children_item_id_key",
      "items__created",
      "items__id_owner_key",
      "items__name_when_a",
      "items_name_key",
    ]);
  });

  it("enforces a partial unique index only on the rows it selects", () => {
    const database = _openBaselineDatabase();
    const insert = database.prepare(
      "insert into items (id, owner_id, name, kind) values (?, 'u', ?, ?)",
    );
    insert.run("1", "Same", "a");

    expect(() => {
      insert.run("2", "SAME", "a");
    }).toThrow(/unique constraint failed/i);
  });

  it("throws for a public table the manifest does not list", () => {
    expect(() => {
      makeBaselineSql({ ...OPTIONS, excludedTables: [] });
    }).toThrow(/server_only/);
  });

  it("throws for a mirrored table the schema does not declare", () => {
    expect(() => {
      makeBaselineSql({
        ...OPTIONS,
        syncableTables: [...OPTIONS.syncableTables, "gone"],
      });
    }).toThrow(/gone/);
  });

  it.each([
    ["column type", "create table public.items (at interval not null);"],
    ["column default", "create table public.items (n int default 1 + 1);"],
    ["column clause", 'create table public.items (n text collate "C");'],
    [
      "table constraint",
      "create table public.items (n int, exclude using gist (n with =));",
    ],
    [
      "alter table",
      `create table public.items (n int);
       alter table public.items add column m int;`,
    ],
  ])("throws for a %s it cannot mirror", (_kind, sql) => {
    expect(() => {
      makeBaselineSql({
        schemaFiles: [sql],
        syncableTables: ["items"],
        excludedTables: [],
      });
    }).toThrow(/items/);
  });
});
