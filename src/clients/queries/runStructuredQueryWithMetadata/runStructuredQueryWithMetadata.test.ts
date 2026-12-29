import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import {
  createConceptAttributeFixture,
  createConceptFixture,
} from "@/clients/queries/__tests__/runStructuredQuery.fixtures";
import { runStructuredQueryWithMetadata } from "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata";
import type { Workspace } from "$/models/Workspace/Workspace";

const { runQueryMock, makeExecutableQueryFromManualQueryMock } = vi.hoisted(
  () => {
    return {
      runQueryMock: vi.fn(),
      makeExecutableQueryFromManualQueryMock: vi.fn(),
    };
  },
);

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock("@/clients/qetl/PublicQuerySession/PublicQuerySession", () => {
  return { PublicQuerySession: { runQuery: vi.fn() } };
});
vi.mock(
  "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery",
  () => {
    return {
      makeExecutableQueryFromManualQuery:
        makeExecutableQueryFromManualQueryMock,
    };
  },
);

beforeEach(() => {
  runQueryMock.mockReset();
  makeExecutableQueryFromManualQueryMock.mockReset();
  makeExecutableQueryFromManualQueryMock.mockImplementation((params) => {
    return Promise.resolve({ query: params.query, didAutoLimit: false });
  });
});

/**
 * `didAutoLimit` is decided deep inside SQL selection, several calls below the
 * public entry point. These tests pin which path reaches the resolver at all,
 * and that when it does, the value the resolver returned is the value the
 * caller sees rather than a constant.
 */
describe("runStructuredQueryWithMetadata", () => {
  it("reports false for raw SQL, which never consults the resolver", async () => {
    const emptyResult = { id: "r1", columns: [], data: [], numRows: 0 };
    runQueryMock.mockResolvedValue(emptyResult);
    makeExecutableQueryFromManualQueryMock.mockResolvedValue({
      query: StructuredQuery.makeEmpty(),
      didAutoLimit: true,
      rowCount: 900000,
    });

    const { result, didAutoLimit, executedSql } =
      await runStructuredQueryWithMetadata({
        auth: "workspace",
        workspaceId: uuid<Workspace.Id>(),
        query: StructuredQuery.makeEmpty(),
        rawSql: "SELECT 1",
      });

    expect(result).toBe(emptyResult);
    expect(executedSql).toBe("SELECT 1");
    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ rawSql: executedSql }),
    );
    expect(didAutoLimit).toBe(false);
    expect(makeExecutableQueryFromManualQueryMock).not.toHaveBeenCalled();
  });

  it("reports true when the resolver bounded a large dataset", async () => {
    makeExecutableQueryFromManualQueryMock.mockResolvedValue({
      query: { ...StructuredQuery.makeEmpty(), limit: 5000 },
      didAutoLimit: true,
      rowCount: 900000,
    });

    const { didAutoLimit } = await runStructuredQueryWithMetadata({
      auth: "workspace",
      workspaceId: uuid<Workspace.Id>(),
      query: StructuredQuery.makeEmpty(),
      rawSql: undefined,
      isStructuredQueryInSync: true,
    });

    expect(didAutoLimit).toBe(true);
  });

  it("returns the SQL it compiled and ran for an out-of-sync query", async () => {
    const concept = createConceptFixture();
    const queryColumns = QueryColumn.makeFromConceptAttributes([
      createConceptAttributeFixture(concept.id, "age"),
    ]);
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    const run = await runStructuredQueryWithMetadata({
      auth: "workspace",
      workspaceId: uuid<Workspace.Id>(),
      query: {
        ...StructuredQuery.makeEmpty(),
        dataSource: concept,
        queryColumns,
      },
      rawSql: undefined,
      isStructuredQueryInSync: false,
    });

    const { rawSql } = runQueryMock.mock.calls[0]![0] as { rawSql: string };
    expect(run.executedSql).toBe(rawSql);
  });

  it("reports no SQL when there is nothing to run", async () => {
    runQueryMock.mockClear();

    const run = await runStructuredQueryWithMetadata({
      auth: "workspace",
      workspaceId: uuid<Workspace.Id>(),
      query: StructuredQuery.makeEmpty(),
      rawSql: undefined,
    });

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(run.executedSql).toBeUndefined();
  });
});
