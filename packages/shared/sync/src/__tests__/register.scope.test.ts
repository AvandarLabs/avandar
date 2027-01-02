import { collect, register } from "@avandar/sync";
import { propEq } from "@avandar/utils";
import {
  facts,
  makeChildFacts,
  parsers,
} from "@sync/src/__tests__/register.fixtures.ts";
import { resetRegistrations } from "@sync/src/register/register.ts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import type { ClientSpec } from "@avandar/sync";

vi.mock("$/db/supabase/AvaSupabase.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("$/db/supabase/AvaSupabase.ts")>();
  // Module objects are frozen. Copy the boundary so the real db method can
  // be spied on without changing application code or constructing a session.
  return { AvaSupabase: { ...actual.AvaSupabase } };
});

// A stand-in, so that creating a client opens no session.
vi.spyOn(AvaSupabase, "db").mockReturnValue({ from: vi.fn() } as never);

beforeEach(() => {
  resetRegistrations();
  vi.stubEnv("MODE", "sync-collect");
  vi.mocked(AvaSupabase.db).mockClear();
});
afterEach(() => {
  resetRegistrations();
  vi.unstubAllEnvs();
});
const spec: ClientSpec = {
  modelName: "ChartLabel",
  tableName: "chart_labels",
  dbTablePrimaryKey: "id",
  parsers,
};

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
