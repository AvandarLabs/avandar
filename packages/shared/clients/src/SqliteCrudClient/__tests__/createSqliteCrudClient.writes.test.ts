import { makeParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import {
  fakeSupabase,
  makeFakeTransport,
  makeWidget,
  makeWidgetSqliteClient,
} from "@clients/SqliteCrudClient/__tests__/createSqliteCrudClient.fixtures.ts";
import { createSqliteCrudClient } from "@clients/SqliteCrudClient/createSqliteCrudClient.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type {
  LooseSqliteClient,
  WidgetModelSpec,
} from "@clients/SqliteCrudClient/__tests__/createSqliteCrudClient.fixtures.ts";

describe("createSqliteCrudClient (writes)", () => {
  let sqliteTransport = makeFakeTransport();

  beforeEach(() => {
    sqliteTransport = makeFakeTransport();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("insert emits an INSERT ... RETURNING and returns the parsed model", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [{ id: "x1", name: "fresh", color: "green" }] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    const result = await client.insert({
      data: { name: "fresh", color: "green" },
    });
    expect(result).toEqual({ id: "x1", name: "fresh", color: "green" });
    expect(received?.sql).toMatch(/insert into "widgets"/);
    expect(received?.sql).toMatch(/returning \*/);
  });

  it("bulkInsert with upsert emits ON CONFLICT DO UPDATE", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [{ id: "x1", name: "fresh", color: null }] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.bulkInsert({
      data: [{ name: "fresh" }],
      upsert: true,
      onConflict: { columnNames: ["id"], ignoreDuplicates: false },
    });
    expect(received?.sql).toMatch(/on conflict \("id"\) do update set/);
  });

  it("bulkInsert with upsert + ignoreDuplicates emits ON CONFLICT DO NOTHING", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [{ id: "x1", name: "fresh", color: null }] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.bulkInsert({
      data: [{ name: "fresh" }],
      upsert: true,
      onConflict: { columnNames: ["id"], ignoreDuplicates: true },
    });
    expect(received?.sql).toMatch(/on conflict \("id"\) do nothing/);
  });

  it("insert stringifies object-valued columns for jsonb storage", async () => {
    type JsonModelSpec = {
      modelName: "JsonWidget";
      tableName: "widgets";
      dbTablePrimaryKey: "id";
      modelPrimaryKeyType: string;
      DBRead: { id: string; config: string };
      Read: { id: string; config: string };
      DBInsert: { id?: string; config: string };
      Insert: { config: unknown };
      DBUpdate: { config?: string };
      Update: { config?: unknown };
    };

    const jsonParsers: ModelCrudParserRegistry<JsonModelSpec> =
      makeParserRegistry<JsonModelSpec>().build({
        modelName: "JsonWidget",
        DBReadSchema: z.object({ id: z.string(), config: z.string() }),
        fromDBReadToModelRead: (r) => {
          return r;
        },
        fromModelInsertToDBInsert: (m) => {
          return {
            config: JSON.stringify(m.config),
          } as JsonModelSpec["DBInsert"];
        },
        fromModelUpdateToDBUpdate: (m) => {
          return {
            config:
              m.config !== undefined ? JSON.stringify(m.config) : undefined,
          } as JsonModelSpec["DBUpdate"];
        },
      });

    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [{ id: "x1", config: '{"theme":"dark"}' }] };
    });

    const client: LooseSqliteClient = createSqliteCrudClient({
      modelName: "JsonWidget",
      tableName: "widgets" as never,
      dbTablePrimaryKey: "id" as never,
      parsers: jsonParsers as never,
      dbClient: fakeSupabase,
      sqliteTransport,
    } as never);

    await client.insert({ data: { config: { theme: "dark" } } });
    const params = received?.params as unknown[];
    expect(params).toContain('{"theme":"dark"}');
  });

  it("bulkInsert flattens row bindings and emits multi-row VALUES", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return {
        rows: [
          { id: "x1", name: "a", color: null },
          { id: "x2", name: "b", color: null },
        ],
      };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.bulkInsert({
      data: [
        { name: "a" } as WidgetModelSpec["Insert"],
        { name: "b" } as WidgetModelSpec["Insert"],
      ],
    });
    expect(received?.sql).toMatch(/values \(\?\), \(\?\)/);
    expect(received?.params).toEqual(["a", "b"]);
  });

  it("bulkInsert with empty input does not call IPC and returns []", async () => {
    const client = makeWidgetSqliteClient(sqliteTransport);
    const result = await client.bulkInsert({ data: [] });
    expect(result).toEqual([]);
    expect(sqliteTransport.query).not.toHaveBeenCalled();
    expect(sqliteTransport.run).not.toHaveBeenCalled();
  });

  it("update emits UPDATE ... SET ... WHERE pk = ? RETURNING *", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [{ id: "x1", name: "renamed", color: "red" }] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    const result = await client.update({
      from: makeWidget("x1"),
      data: { name: "renamed" },
    });
    expect(result).toEqual({ id: "x1", name: "renamed", color: "red" });
    expect(received?.sql).toMatch(
      /update "widgets" set "name" = \? where "id" = \?/,
    );
    expect(received?.params).toEqual(["renamed", "x1"]);
  });

  it("delete emits a DELETE through rdb.run", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.run.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { changes: 1, lastInsertRowid: 0 };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.delete({ from: makeWidget("x1") });
    expect(received?.sql).toBe('delete from "widgets" where "id" = ?');
    expect(received?.params).toEqual(["x1"]);
  });

  it("bulkDelete emits DELETE ... WHERE pk IN (?, ?, ...) through rdb.run", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.run.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { changes: 3, lastInsertRowid: 0 };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.bulkDelete({ from: ["x1", "x2", "x3"].map(makeWidget) });
    expect(received?.sql).toBe('delete from "widgets" where "id" in (?, ?, ?)');
    expect(received?.params).toEqual(["x1", "x2", "x3"]);
  });

  it("bulkDelete with empty input does not call IPC", async () => {
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.bulkDelete({ from: [] });
    expect(sqliteTransport.query).not.toHaveBeenCalled();
    expect(sqliteTransport.run).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "an update",
      write: (client: LooseSqliteClient): Promise<unknown> => {
        return client.update({
          from: makeWidget("x1"),
          data: { name: "renamed" },
          onlyIfUnchanged: true,
        });
      },
    },
    {
      name: "a delete",
      write: (client: LooseSqliteClient): Promise<unknown> => {
        return client.delete({ from: makeWidget("x1"), onlyIfUnchanged: true });
      },
    },
  ])("refuses $name that needs an unchanged record", async ({ write }) => {
    const client = makeWidgetSqliteClient(sqliteTransport);

    await expect(write(client)).rejects.toThrow(
      "This data store cannot check whether a record is unchanged.",
    );
    expect(sqliteTransport.query).not.toHaveBeenCalled();
    expect(sqliteTransport.run).not.toHaveBeenCalled();
  });

  it.each(["update", "delete"] as const)(
    "refuses an %s of a record without its key",
    async (method) => {
      const client = makeWidgetSqliteClient(sqliteTransport);
      const { id: _id, ...unnamed } = makeWidget("x1");

      await expect(
        client[method]({ from: unnamed, data: { name: "renamed" } }),
      ).rejects.toThrow("The record has no value in its key column id.");
      expect(sqliteTransport.query).not.toHaveBeenCalled();
      expect(sqliteTransport.run).not.toHaveBeenCalled();
    },
  );
});
