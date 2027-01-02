import { makeParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import { createSqliteCrudClient } from "@clients/SqliteCrudClient/createSqliteCrudClient.ts";
import { vi } from "vitest";
import { z } from "zod";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mock } from "vitest";

type FakeQueryResult = { rows: Array<Record<string, unknown>> };
type FakeRunResult = { changes: number; lastInsertRowid: number };
type FakeRequest = { sql: string; params: unknown[] };

/** Fake SQLite transport spy used across `createSqliteCrudClient` tests. */
export type FakeSqliteTransport = {
  query: Mock<
    (request: FakeRequest) => FakeQueryResult | Promise<FakeQueryResult>
  >;
  run: Mock<(request: FakeRequest) => FakeRunResult | Promise<FakeRunResult>>;
};

/** Model spec for the Widget fixture used by `createSqliteCrudClient` tests. */
export type WidgetModelSpec = {
  modelName: "Widget";
  tableName: "widgets";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: string;
  DBRead: { id: string; name: string; color: string | null };
  Read: { id: string; name: string; color: string | null };
  DBInsert: { id?: string; name: string; color?: string | null };
  Insert: { name: string; color?: string | null };
  DBUpdate: { name?: string; color?: string | null };
  Update: { name?: string; color?: string | null };
};

/**
 * Loosened SQLite CRUD client type so tests exercise runtime SQL emission
 * without satisfying the live `RegisteredSupabaseDatabase` constraint.
 */
/* oxlint-disable-next-line typescript/no-explicit-any --
   Fixture tables are not in the registered Supabase database */
export type LooseSqliteClient = any;

const WidgetDBReadSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().nullable(),
});

const widgetParsers: ModelCrudParserRegistry<WidgetModelSpec> =
  makeParserRegistry<WidgetModelSpec>().build({
    modelName: "Widget",
    DBReadSchema: WidgetDBReadSchema,
    fromDBReadToModelRead: (r) => {
      return r;
    },
    fromModelInsertToDBInsert: (m) => {
      return m as WidgetModelSpec["DBInsert"];
    },
    fromModelUpdateToDBUpdate: (m) => {
      return m;
    },
  });

/** Stub Supabase client shared across `createSqliteCrudClient` test files. */
export const fakeSupabase: SupabaseClient = {} as SupabaseClient;

/** Creates a pair of Vitest spies implementing `SqliteTransport`. */
export function makeFakeTransport(): FakeSqliteTransport {
  return {
    query: vi.fn<
      (request: FakeRequest) => FakeQueryResult | Promise<FakeQueryResult>
    >(() => {
      return { rows: [] };
    }),
    run: vi.fn<
      (request: FakeRequest) => FakeRunResult | Promise<FakeRunResult>
    >(() => {
      return { changes: 0, lastInsertRowid: 0 };
    }),
  };
}

/** Returns the stored widget with this ID, as a person read it. */
export function makeWidget(id: string): WidgetModelSpec["Read"] {
  return { id, name: "before", color: "red" };
}

/** Creates a Widget SQLite CRUD client bound to `sqliteTransport`. */
export function makeWidgetSqliteClient(
  sqliteTransport: FakeSqliteTransport,
): LooseSqliteClient {
  return createSqliteCrudClient({
    modelName: "Widget",
    tableName: "widgets" as never,
    dbTablePrimaryKey: "id" as never,
    parsers: widgetParsers as never,
    dbClient: fakeSupabase,
    sqliteTransport,
  } as never);
}
