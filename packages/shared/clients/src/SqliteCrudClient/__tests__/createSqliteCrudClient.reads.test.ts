import {
  fakeSupabase,
  makeFakeTransport,
  makeWidgetSqliteClient,
} from "@clients/SqliteCrudClient/__tests__/createSqliteCrudClient.fixtures.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("createSqliteCrudClient (reads)", () => {
  let sqliteTransport = makeFakeTransport();

  beforeEach(() => {
    sqliteTransport = makeFakeTransport();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("getById issues an rdb.query with parameterised SQL", async () => {
    sqliteTransport.query.mockImplementation(() => {
      return { rows: [{ id: "x1", name: "test", color: "red" }] };
    });

    const client = makeWidgetSqliteClient(sqliteTransport);
    const result = await client.getById({ id: "x1" });

    expect(result).toEqual({ id: "x1", name: "test", color: "red" });
    expect(sqliteTransport.query).toHaveBeenCalledWith(
      expect.objectContaining({
        sql: expect.stringContaining('from "widgets"'),
        params: ["x1"],
      }),
    );
  });

  it("getById returns undefined for a nullish id without calling IPC", async () => {
    const client = makeWidgetSqliteClient(sqliteTransport);
    const result = await client.getById({ id: null });
    expect(result).toBeUndefined();
    expect(sqliteTransport.query).not.toHaveBeenCalled();
    expect(sqliteTransport.run).not.toHaveBeenCalled();
  });

  it("getCount issues a count query and returns the integer", async () => {
    sqliteTransport.query.mockImplementation(() => {
      return { rows: [{ _count: 42 }] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    const count = await client.getCount({});
    expect(count).toBe(42);
  });

  it("getPage applies LIMIT/OFFSET correctly", async () => {
    let pageCall: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      const req = payload as Record<string, unknown>;
      const sql = String(req.sql ?? "");
      if (sql.includes("count(*)")) {
        return { rows: [{ _count: 0 }] };
      }
      pageCall = req;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({ pageSize: 25, pageNum: 3 });
    expect(pageCall?.sql).toMatch(/limit \? offset \?/);
    expect(pageCall?.params).toEqual([25, 75]);
  });

  it("getPage applies WHERE filters with eq", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({
      pageSize: 10,
      pageNum: 0,
      where: { color: { eq: "red" } },
    });
    expect(received?.sql).toMatch(/where "color" = \?/);
    expect(received?.params).toEqual(["red", 10, 0]);
  });

  it("getPage orders by the requested columns before the page window", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({
      pageSize: 10,
      pageNum: 0,
      orderBy: [
        { column: "color", direction: "asc" },
        { column: "name", direction: "desc" },
      ],
    });
    expect(received?.sql).toMatch(/order by "color" asc, "name" desc limit \?/);
    expect(received?.params).toEqual([10, 0]);
  });

  it("getPage applies WHERE filters with in", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({
      pageSize: 10,
      pageNum: 0,
      where: { color: { in: ["red", "blue"] } },
    });
    expect(received?.sql).toMatch(/where "color" in \(\?, \?\)/);
    expect(received?.params).toEqual(["red", "blue", 10, 0]);
  });

  it("getPage applies WHERE filters with is null and binds no value", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({
      pageSize: 10,
      pageNum: 0,
      where: { color: { is: null } },
    });
    expect(received?.sql).toMatch(/where "color" is null/);
    expect(received?.params).toEqual([10, 0]);
  });

  it("getPage degrades an empty IN to a contradiction so no rows return", async () => {
    let received: Record<string, unknown> | undefined;
    sqliteTransport.query.mockImplementation((payload) => {
      received = payload as Record<string, unknown>;
      return { rows: [] };
    });
    const client = makeWidgetSqliteClient(sqliteTransport);
    await client.getPage({
      pageSize: 10,
      pageNum: 0,
      where: { color: { in: [] } },
    });
    expect(received?.sql).toMatch(/where 1 = 0/);
  });

  it("exposes .getDb() returning the same Supabase client", () => {
    const client = makeWidgetSqliteClient(sqliteTransport);
    expect(client.getDb()).toBe(fakeSupabase);
  });
});
