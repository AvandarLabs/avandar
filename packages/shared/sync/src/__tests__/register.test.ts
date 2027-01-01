import { collect, register, standardCases } from "@avandar/sync";
import { prop, propEq } from "@avandar/utils";
import {
  facts,
  makeChildFacts,
  parsers,
} from "@sync/src/__tests__/register.fixtures.ts";
import { resetRegistrations } from "@sync/src/register/register.ts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { ClientSpec } from "@avandar/sync";

vi.mock("$/db/supabase/AvaSupabase.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("$/db/supabase/AvaSupabase.ts")>();
  // Module objects are frozen. Copy the boundary so the real db method can
  // be spied on without changing application code or constructing a session.
  return { AvaSupabase: { ...actual.AvaSupabase } };
});

const dbSpy = vi
  .spyOn(AvaSupabase, "db")
  .mockReturnValue({ from: vi.fn() } as never);

beforeEach(() => {
  resetRegistrations();
  vi.stubEnv("MODE", "sync-collect");
  vi.mocked(AvaSupabase.db).mockClear();
});
afterEach(() => {
  resetRegistrations();
  vi.unstubAllEnvs();
});
it("A new client registers without another list", () => {
  createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers,
  } as never);
  expect(collect(facts).tables).toContainEqual(
    expect.objectContaining({ name: "chart_labels" }),
  );
});

it("A field missing from a parser fails generation", () => {
  createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers: { ...parsers, dbKeys: ["id", "workspace_id"] },
  } as never);
  expect(() => {
    return collect(facts);
  }).toThrow(/parser/);
});

it("collects a client with custom queries without constructing a session", () => {
  createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers,
    queries: () => {
      throw new Error("collection must not execute custom queries");
    },
  } as never);
  expect(collect(facts).tables).toEqual([
    expect.objectContaining({ name: "chart_labels", standard: false }),
  ]);
  expect(AvaSupabase.db).not.toHaveBeenCalled();
});

it("collects a client whose method is wrapped at module load and throws only when the wrapped method is called", () => {
  const client: { getById: (params: { id: string }) => unknown } =
    createRdbCrudClient({
      modelName: "ChartLabel",
      tableName: "chart_labels",
      dbTablePrimaryKey: "id",
      parsers,
    } as never);
  const wrap = (method: typeof client.getById): typeof client.getById => {
    return (params) => {
      return method(params);
    };
  };
  const wrappedClient = { ...client, getById: wrap(client.getById) };

  expect(collect(facts).tables).toEqual([
    expect.objectContaining({ name: "chart_labels" }),
  ]);
  expect(() => {
    return wrappedClient.getById({ id: "label-1" });
  }).toThrow("Cannot call getById during client collection");
});

const spec: ClientSpec = {
  modelName: "ChartLabel",
  tableName: "chart_labels",
  dbTablePrimaryKey: "id",
  parsers,
};

it("uses the ordinary web factory when collection mode is off", async () => {
  vi.stubEnv("MODE", "development");
  const custom = vi.fn(async () => {
    return "web-result";
  });
  const client: object = createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers,
    queries: ({ dbClient }: { dbClient: unknown }) => {
      expect(dbClient).toBe(dbSpy.mock.results[0]?.value);
      return { custom };
    },
  } as never);
  expect(await (client as { custom: () => Promise<string> }).custom()).toBe(
    "web-result",
  );
  expect(dbSpy).toHaveBeenCalledTimes(2);
  expect(collect(facts).tables).toEqual([]);
});

it("collects standard clients without either eager session access", () => {
  createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers,
  } as never);
  expect(collect(facts).tables[0]?.scope).toEqual({ column: "workspace_id" });
  expect(dbSpy).not.toHaveBeenCalled();
});

it("rejects duplicate registrations and unknown tables", () => {
  register(spec);
  expect(() => {
    return register(spec);
  }).toThrow(/Duplicate/);
  expect(() => {
    return collect({ ...facts, tables: [] });
  }).toThrow(/Unknown table/);
});

it.each([
  [{ columns: { label: "private" } }, /both/],
  [{ columns: { missing: "private" } }, /Unknown serverOnly/],
  [{ columns: { label: " " } }, /reason/],
  [{ table: "" }, /reason/],
])("rejects invalid serverOnly marks %j", (serverOnly, error) => {
  register({ ...spec, serverOnly });
  expect(() => {
    return collect(facts);
  }).toThrow(error);
});

it("excludes a reasoned server-only table and column", () => {
  register({ ...spec, serverOnly: { table: "provider credentials" } });
  expect(collect(facts).tables).toEqual([]);
  resetRegistrations();
  register({
    ...spec,
    parsers: { dbKeys: ["id", "workspace_id"] },
    serverOnly: { columns: { label: "licensed text" } },
  });
  expect(collect(facts).tables[0]?.columns.map(prop("name"))).toEqual([
    "id",
    "workspace_id",
  ]);
});

it.each(["constructor", "ordinary"])(
  "rejects an omitted %s column without its own exclusion",
  (name) => {
    const schema = structuredClone(facts);
    schema.tables[0]!.columns.push({ name, type: "text", nullable: true });
    register(spec);
    expect(() => {
      collect(schema);
    }).toThrow(`Unclassified column chart_labels.${name}`);
  },
);

it("accepts an explicit reason for excluding the constructor column", () => {
  const schema = structuredClone(facts);
  schema.tables[0]!.columns.push({
    name: "constructor",
    type: "text",
    nullable: true,
  });
  register({
    ...spec,
    serverOnly: { columns: { constructor: "Provider metadata" } },
  });
  expect(collect(schema).tables[0]?.columns.map(prop("name"))).toEqual([
    "id",
    "label",
    "workspace_id",
  ]);
});

it("names the change time of a table only if the parser reads that column", () => {
  const schema = structuredClone(facts);
  const table = schema.tables[0]!;
  table.changeTimeColumn = "updated_at";
  table.columns.push({
    name: "updated_at",
    type: "timestamptz",
    nullable: false,
  });
  table.grants.select.push("updated_at");
  register({
    ...spec,
    parsers: { dbKeys: [...parsers.dbKeys, "updated_at"] },
  });
  expect(collect(schema).tables[0]?.changeTimeColumn).toBe("updated_at");
  resetRegistrations();
  register({
    ...spec,
    serverOnly: { columns: { updated_at: "Provider metadata" } },
  });
  expect(collect(schema).tables[0]?.changeTimeColumn).toBeNull();
});

it("rejects unknown parser keys and unreadable columns", () => {
  register({ ...spec, parsers: { dbKeys: [...parsers.dbKeys, "missing"] } });
  expect(() => {
    return collect(facts);
  }).toThrow(/Unknown parser key/);
  resetRegistrations();
  register(spec);
  const invalid = structuredClone(facts);
  invalid.tables[0]!.grants.select = ["id", "workspace_id"];
  expect(() => {
    return collect(invalid);
  }).toThrow(/Unreadable parser column/);
});

it("derives required writes and prohibits primary key and workspace updates", () => {
  register(spec);
  expect(collect(facts).tables[0]).toMatchObject({
    deletable: true,
    columns: [
      { name: "id", writePolicy: "insert_required" },
      { name: "label", writePolicy: "insert_required_updatable" },
      { name: "workspace_id", writePolicy: "insert_required" },
    ],
  });
});

it("marks a column that can be changed but not set on a new row", () => {
  register(spec);
  const reviewable = structuredClone(facts);
  reviewable.tables[0]!.grants = {
    ...reviewable.tables[0]!.grants,
    insert: [],
    update: ["label"],
    delete: false,
  };
  const catalog = collect(reviewable);
  expect(catalog.tables[0]).toMatchObject({
    writable: true,
    deletable: false,
    columns: [
      { name: "id", writePolicy: "read_only" },
      { name: "label", writePolicy: "update_only" },
      { name: "workspace_id", writePolicy: "read_only" },
    ],
  });
  expect(
    standardCases(catalog)
      .map(prop("name"))
      .filter((name) => {
        return name !== "lostAccess";
      }),
  ).toEqual(["edit", "restart", "refuse", "conflict"]);
});

it("syncs rows with an optional workspace only when the client says so", () => {
  const optional = structuredClone(facts);
  optional.tables[0]!.columns.find(
    propEq("name", "workspace_id"),
  )!.nullable = true;
  register(spec);
  expect(() => {
    return collect(optional);
  }).toThrow(/workspace_id must be a required UUID/);
  resetRegistrations();
  register({ ...spec, syncScope: "workspace" });
  expect(collect(optional).tables[0]?.scope).toEqual({
    column: "workspace_id",
  });
});

it("keeps generated columns read-only despite a table write grant", () => {
  register(spec);
  const generated = structuredClone(facts);
  generated.tables[0]!.columns.find(propEq("name", "label"))!.generatedSql =
    "'generated'";
  expect(
    collect(generated).tables[0]?.columns.find(propEq("name", "label"))
      ?.writePolicy,
  ).toBe("read_only");
});

it("infers one required cascading parent scope", () => {
  register({
    ...spec,
    tableName: "child",
    parsers: { dbKeys: ["id", "parent_id"] },
  });
  expect(collect(makeChildFacts()).tables[0]?.scope).toEqual({
    through: ["parent_id"],
    column: "workspace_id",
  });
});

it("rejects ambiguous, nullable, and missing scope paths", () => {
  register({
    ...spec,
    tableName: "child",
    parsers: { dbKeys: ["id", "parent_id"] },
  });
  const childFacts = makeChildFacts();
  const child = childFacts.tables[1]!;
  child.foreignKeys.push({ ...child.foreignKeys[0]! });
  expect(() => {
    return collect(childFacts);
  }).toThrow(/Ambiguous scope/);
  child.foreignKeys.pop();
  child.columns[1]!.nullable = true;
  expect(() => {
    return collect(childFacts);
  }).toThrow(/Unplaceable scope/);
  child.foreignKeys = [];
  expect(() => {
    return collect(childFacts);
  }).toThrow(/Unplaceable scope/);
});

it("assigns explicit account scope to a relation without a workspace path", () => {
  const scopedFacts = makeChildFacts();
  scopedFacts.tables[1]!.foreignKeys = [];
  register({
    ...spec,
    tableName: "child",
    parsers: { dbKeys: ["id", "parent_id"] },
    syncScope: "account",
  });
  expect(collect(scopedFacts).tables[0]?.scope).toEqual({ account: true });
});

it("retains the SQL expressions and runtime tags for UUID and person defaults", () => {
  register(spec);
  const defaults = structuredClone(facts);
  defaults.tables[0]!.columns[0]!.defaultSql = "gen_random_uuid()";
  defaults.tables[0]!.columns[1]!.defaultSql = "auth.uid()";
  expect(collect(defaults).tables[0]?.columns).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "id",
        defaultSql: "gen_random_uuid()",
        defaultValue: { kind: "generated_uuid" },
      }),
      expect.objectContaining({
        name: "workspace_id",
        defaultSql: "auth.uid()",
        defaultValue: { kind: "person_id" },
      }),
    ]),
  );
});

it.each([
  ["E'\\r\\n\\t\\b\\f'", "\r\n\t\b\f"],
  ["e'a''b\\'c\\\\n'::text", "a'b'c\\n"],
  ["'a''b\\n'", "a'b\\n"],
])("preserves the Postgres string value of %s", (sql, value) => {
  register(spec);
  const defaults = structuredClone(facts);
  defaults.tables[0]!.columns.find(propEq("name", "label"))!.defaultSql = sql;
  expect(
    collect(defaults).tables[0]?.columns.find(propEq("name", "label"))
      ?.defaultValue,
  ).toEqual({ kind: "literal", value });
});

it("rejects unsupported escapes instead of storing their spelling", () => {
  register(spec);
  const defaults = structuredClone(facts);
  defaults.tables[0]!.columns.find(propEq("name", "label"))!.defaultSql =
    "E'\\x0a'";
  expect(() => {
    return collect(defaults);
  }).toThrow(/Unsupported.*escape.*\\x.*(?:[Tt]each|[Cc]lassify)/);
});

it("rejects invalid direct scope and a server-only workspace column", () => {
  register(spec);
  const invalid = structuredClone(facts);
  invalid.tables[0]!.columns[1]!.nullable = true;
  expect(() => {
    return collect(invalid);
  }).toThrow(/Invalid scope/);
  resetRegistrations();
  register({
    ...spec,
    parsers: { dbKeys: ["id", "label"] },
    serverOnly: { columns: { workspace_id: "private" } },
  });
  expect(() => {
    return collect(facts);
  }).toThrow(/Unreadable scope/);
});

it("refuses a view with an indirect workspace scope", () => {
  register({
    ...spec,
    tableName: "child",
    parsers: { dbKeys: ["id", "parent_id"] },
  });
  const scoped = makeChildFacts();
  scoped.views = [scoped.tables.pop()!];
  expect(() => {
    return collect(scoped);
  }).toThrow(/Unplaceable scope/);
});
