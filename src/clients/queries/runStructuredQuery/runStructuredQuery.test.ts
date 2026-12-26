import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { ConceptStatusColumn } from "$/models/queries/ConceptStatusColumn/ConceptStatusColumn";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import {
  createConceptAttributeFixture,
  createConceptFixture,
  createDatasetFixture,
  SNAPSHOT_REVISION,
} from "@/clients/queries/__tests__/runStructuredQuery.fixtures";
import { runStructuredQuery } from "@/clients/queries/runStructuredQuery/runStructuredQuery";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  runQueryMock,
  publicRunQueryMock,
  makeExecutableQueryFromManualQueryMock,
} = vi.hoisted(() => {
  return {
    runQueryMock: vi.fn(),
    publicRunQueryMock: vi.fn(),
    makeExecutableQueryFromManualQueryMock: vi.fn(),
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock("@/clients/qetl/PublicQuerySession/PublicQuerySession", () => {
  return { PublicQuerySession: { runQuery: publicRunQueryMock } };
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
  publicRunQueryMock.mockReset();
  makeExecutableQueryFromManualQueryMock.mockReset();
  makeExecutableQueryFromManualQueryMock.mockImplementation((params) => {
    return Promise.resolve({ query: params.query, didAutoLimit: false });
  });
});

describe("runStructuredQuery", () => {
  const workspaceId = uuid<Workspace.Id>();

  it("runs caller-supplied raw SQL verbatim", async () => {
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });
    await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: StructuredQuery.makeEmpty(),
      rawSql: "SELECT 1 AS one",
    });
    expect(runQueryMock).toHaveBeenCalledWith({
      rawSql: "SELECT 1 AS one",
      workspaceId,
    });
  });

  it("runs workspace-published raw SQL against the private snapshot client", async () => {
    const dashboardId = uuid<Dashboard.Id>();
    publicRunQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    await runStructuredQuery({
      auth: "workspace_published",
      publicAvaPageId: dashboardId,
      snapshotRevision: SNAPSHOT_REVISION,
      query: StructuredQuery.makeEmpty(),
      rawSql: "SELECT 1 AS one",
    });

    expect(publicRunQueryMock).toHaveBeenCalledWith({
      rawSql: "SELECT 1 AS one",
      dashboardId,
      visibility: "workspace",
      snapshotRevision: SNAPSHOT_REVISION,
    });
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("returns an empty result when there is nothing to run", async () => {
    const result = await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: StructuredQuery.makeEmpty(),
      rawSql: undefined,
    });
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(result.numRows).toBe(0);
    expect(result.data).toEqual([]);
  });

  it("rejects structured queries on snapshot routes", async () => {
    const dashboardId = uuid<Dashboard.Id>();

    await expect(
      runStructuredQuery({
        auth: "public",
        publicAvaPageId: dashboardId,
        snapshotRevision: SNAPSHOT_REVISION,
        query: StructuredQuery.makeEmpty(),
        rawSql: undefined,
      }),
    ).rejects.toThrow(/raw SQL/i);

    await expect(
      runStructuredQuery({
        auth: "workspace_published",
        publicAvaPageId: dashboardId,
        snapshotRevision: SNAPSHOT_REVISION,
        query: StructuredQuery.makeEmpty(),
        rawSql: undefined,
      }),
    ).rejects.toThrow(/raw SQL/i);
  });

  it("rejects generated structured SQL on every snapshot route", async () => {
    const dashboardId = uuid<Dashboard.Id>();
    const query = {
      ...StructuredQuery.makeEmpty(),
      dataSource: createDatasetFixture(),
    };

    await expect(
      runStructuredQuery({
        auth: "public",
        publicAvaPageId: dashboardId,
        snapshotRevision: SNAPSHOT_REVISION,
        query,
        rawSql: undefined,
      }),
    ).rejects.toThrow(/raw SQL/i);

    await expect(
      runStructuredQuery({
        auth: "workspace_published",
        publicAvaPageId: dashboardId,
        snapshotRevision: SNAPSHOT_REVISION,
        query,
        rawSql: undefined,
      }),
    ).rejects.toThrow(/raw SQL/i);

    expect(publicRunQueryMock).not.toHaveBeenCalled();
  });

  it("runs an out-of-sync case type query as SQL over the case type's view", async () => {
    const concept = createConceptFixture();
    const [ageColumn] = QueryColumn.makeFromConceptAttributes([
      createConceptAttributeFixture(concept.id, "age"),
    ]);
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: {
        ...StructuredQuery.makeEmpty(),
        dataSource: concept,
        queryColumns: [ageColumn!],
      },
      rawSql: undefined,
      isStructuredQueryInSync: false,
    });

    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: expect.stringContaining(`"concept_${concept.id}"`),
      }),
    );
  });

  it("selects the status column in an out-of-sync case type query", async () => {
    const concept = createConceptFixture();
    const [ageColumn] = QueryColumn.makeFromConceptAttributes([
      createConceptAttributeFixture(concept.id, "age"),
    ]);
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: {
        ...StructuredQuery.makeEmpty(),
        dataSource: concept,
        queryColumns: [
          ageColumn!,
          QueryColumn.makeFromConceptStatusColumn(
            ConceptStatusColumn.fromConceptId(concept.id),
          ),
        ],
      },
      rawSql: undefined,
      isStructuredQueryInSync: false,
    });

    const { rawSql } = runQueryMock.mock.calls[0]![0] as { rawSql: string };
    expect(rawSql).toContain('"status"');
  });

  it("gives each of two fields whose names match without case its own result name", async () => {
    const concept = createConceptFixture();
    const [age, secondAge] = QueryColumn.makeFromConceptAttributes([
      createConceptAttributeFixture(concept.id, "age"),
      createConceptAttributeFixture(concept.id, "Age"),
    ]);
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: {
        ...StructuredQuery.makeEmpty(),
        dataSource: concept,
        queryColumns: [age!, secondAge!],
      },
      rawSql: undefined,
      isStructuredQueryInSync: false,
    });

    const { rawSql } = runQueryMock.mock.calls[0]![0] as { rawSql: string };
    expect(rawSql).toContain('"age" as "age"');
    expect(rawSql).toContain('"Age_2" as "Age_2"');
  });

  it("reads a renamed case type field from the column the view emits for it", async () => {
    const concept = createConceptFixture();
    const [keyNamedColumn, ageColumn] = QueryColumn.makeFromConceptAttributes([
      createConceptAttributeFixture(concept.id, "external_id"),
      createConceptAttributeFixture(concept.id, "age"),
    ]);
    runQueryMock.mockResolvedValue({
      id: uuid(),
      data: [],
      columns: [],
      numRows: 0,
    });

    await runStructuredQuery({
      auth: "workspace",
      workspaceId,
      query: {
        ...StructuredQuery.makeEmpty(),
        dataSource: concept,
        queryColumns: [keyNamedColumn!, ageColumn!],
        aggregations: {
          [keyNamedColumn!.id]: "group_by",
          [ageColumn!.id]: "count",
        },
      },
      rawSql: undefined,
      isStructuredQueryInSync: false,
    });

    const { rawSql } = runQueryMock.mock.calls[0]![0] as { rawSql: string };
    expect(rawSql).toContain('"external_id_2" as "external_id"');
    expect(rawSql).toContain('group by "external_id_2"');
  });
});
