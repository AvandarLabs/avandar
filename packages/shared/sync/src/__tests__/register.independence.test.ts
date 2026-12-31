import { collect, register } from "@avandar/sync";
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

it("rejects an inherited SQL type name and accepts an explicitly declared enum of that name", () => {
  register(spec);
  const schema = structuredClone(facts);
  const label = schema.tables[0]?.columns.find(({ name }) => {
    return name === "label";
  });
  if (!label) {
    throw new Error("Fixture must declare the label column");
  }
  label.type = "public.constructor";

  expect(() => {
    return collect(schema);
  }).toThrow(/Unsupported catalog type.*constructor/);
  schema.enums = { constructor: ["draft"] };
  expect(collect(schema).tables[0]?.columns).toContainEqual(
    expect.objectContaining({ name: "label", enumValues: ["draft"] }),
  );
});

it("keeps collected scope, keys, and enum arrays independent of schema facts", () => {
  const schema = makeChildFacts();
  const child = schema.tables.find(({ name }) => {
    return name === "child";
  });
  const parentId = child?.columns.find(({ name }) => {
    return name === "parent_id";
  });
  if (!child || !parentId) {
    throw new Error("Fixture must declare the child relation and parent key");
  }
  child.columns.push({ name: "status", type: "status_kind", nullable: false });
  child.grants.select.push("status");
  child.uniqueKeys.push(["parent_id"]);
  schema.enums = { status_kind: ["draft"] };
  register({
    ...spec,
    tableName: "child",
    parsers: { dbKeys: ["id", parentId.name, "status"] },
  });

  const catalog = collect(schema);
  const table = catalog.tables[0];
  if (!table || !("column" in table.scope)) {
    throw new Error("Fixture must produce a workspace-scoped table");
  }
  const original = structuredClone(catalog);
  table.scope.through?.push("extra");
  table.uniqueKeys[0]?.push("extra");
  table.foreignKeys[0]?.references.push("extra");
  table.columns
    .find(({ name }) => {
      return name === "status";
    })
    ?.enumValues?.push("extra");

  expect(collect(schema)).toEqual(original);
});
