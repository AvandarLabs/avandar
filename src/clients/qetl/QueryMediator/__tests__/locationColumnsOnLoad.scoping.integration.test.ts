/**
 * Integration tests verifying located query scoping: concept expansion,
 * authorized dependency bounds (never all lease IDs), zero dependencies,
 * public `stored` isolation, and virtual dataset forwarding.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePrincipalKeyFromPublicSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  EXTRA_LEASE_DATASET_ID,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  installTimedLocationQueryClient,
  loadCsvMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  makeLocatedColumnsWithNotes,
  resetLocatedCoverageTestState,
  runRawQueryMock,
  VIRTUAL_LOCATED_DATASET_ID,
  virtualSourceGetAllMock,
  writeCachedLocatedBlob,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { isLocationAuthDeniedError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
const DASHBOARD_ID = "dddddddd-4444-4444-8444-dddddddddddd";
const PUBLIC_PRINCIPAL_KEY = makePrincipalKeyFromPublicSession({
  bucket: "published",
  dashboardId: DASHBOARD_ID,
  snapshotRevision: "2026-12-20T10:00:00.000Z",
});

let relationCache: InMemoryRelationCache;

beforeEach(() => {
  relationCache = resetLocatedCoverageTestState();
});

afterEach(() => {
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator located scoping and mode isolation", () => {
  it("expands concept dependencies, maps latitude to stored inputs, and scopes reads away from unused lease IDs", async () => {
    const conceptPlan: ConceptRelationPlan = {
      ref: { kind: "concept", id: CONCEPT_ID },
      contributingDatasetIds: [LOCATED_DATASET_ID],
      spineRows: [{ externalId: "p1", statusName: "Active" }],
      attributeColumns: [
        {
          kind: "dataset_column",
          attributeId: "attr-lat" as ConceptAttribute.Id,
          attributeName: "lat",
          selectColumnName: "latitude",
          datasetId: LOCATED_DATASET_ID,
          columnDataType: "double",
          primaryKeyColumnName: "notes",
          valuePickerRuleType: "first",
          valueShape: "single",
        },
      ],
    };
    datasetColumnGetAllMock.mockResolvedValue([
      ...makeLocatedColumnsWithNotes(),
      makeLocatedColumnForTest({
        id: "33333333-3333-4333-8333-333333333307" as DatasetColumn.Id,
        originalName: "region",
        name: "region",
        columnIdx: 6,
      }),
    ]);
    datasetGetAllMock.mockResolvedValue([
      {
        id: LOCATED_DATASET_ID,
        name: "places",
        sourceType: "csv_file",
        workspaceId: LOCATED_WORKSPACE_ID,
      },
    ]);
    csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
    const assertQueryDependencies = vi.fn(
      async (ids: readonly Dataset.Id[]) => {
        return [...ids];
      },
    );
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [];
      },
      assertQueryDependencies,
      planConceptRelations: async () => {
        return [conceptPlan];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID, EXTRA_LEASE_DATASET_ID];
      },
    });

    await mediator.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    expect(assertQueryDependencies).toHaveBeenCalledWith([LOCATED_DATASET_ID]);
    expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
    expect(datasetColumnGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { in: [LOCATED_DATASET_ID] } },
    });
    expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledTimes(1);
    expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledWith({
      datasetId: LOCATED_DATASET_ID,
    });
    expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledTimes(1);
    expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledWith({
      datasetId: LOCATED_DATASET_ID,
    });
    const acquiredColumns = acquireMock.mock.calls[0]?.[0]?.columns;
    expect(acquiredColumns).toEqual(["city", "notes", "street"]);
    expect(acquiredColumns).toContain("street");
    expect(acquiredColumns).not.toContain("latitude");
    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        tableName: LOCATED_DATASET_ID,
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
    expect(loadCsvMock).toHaveBeenCalledTimes(1);
  });

  it("skips column and location catalog reads entirely when a query names no datasets", async () => {
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID, EXTRA_LEASE_DATASET_ID];
      },
    });

    await mediator.runQuery({ rawSql: "SELECT 1 AS ok" });

    expect(datasetColumnGetAllMock).not.toHaveBeenCalled();
    expect(locationSettingsGetByDatasetIdMock).not.toHaveBeenCalled();
    expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).toHaveBeenCalledTimes(1);
  });

  it("touches neither catalog nor workspace storage bytes in public stored mode", async () => {
    await writeCachedLocatedBlob({
      cache: relationCache,
      principal: LOCATED_PRINCIPAL_KEY,
      payload: new Blob(["workspace-secret-bytes"]),
    });
    const publicCache = createInMemoryRelationCache();
    await writeCachedLocatedBlob({
      cache: publicCache,
      principal: PUBLIC_PRINCIPAL_KEY,
      payload: new Blob(["public-snapshot-bytes"]),
    });
    const workspaceReadSpy = vi.spyOn(relationCache, "readPayload");
    const mediator = await createLocatedWorkspaceMediator({
      relationCache: publicCache,
      principalKey: PUBLIC_PRINCIPAL_KEY,
      datasetColumnSource: "stored",
      omitWorkspaceAuthorization: true,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    await mediator.runQuery({
      rawSql: `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(datasetColumnGetAllMock).not.toHaveBeenCalled();
    expect(locationSettingsGetByDatasetIdMock).not.toHaveBeenCalled();
    expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
    expect(workspaceReadSpy).not.toHaveBeenCalled();
    const loadCall = loadParquetMock.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(Object.keys(loadCall).sort()).toEqual([
      "blob",
      "columnReplacements",
      "datasetDuckDbLease",
      "tableName",
    ]);
    expect(loadCall.columnReplacements).toEqual({});
    expect(await (loadCall.blob as Blob).text()).toBe("public-snapshot-bytes");
  });

  it("preserves virtual definitions, callbacks, and nested lease forwarding while joining base datasets", async () => {
    const virtualSql = `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`;
    datasetGetAllMock.mockImplementation(
      async (filter?: { where?: { id?: { in?: readonly string[] } } }) => {
        const ids = filter?.where?.id?.in ?? [];
        return ids.flatMap((id) => {
          if (id === VIRTUAL_LOCATED_DATASET_ID) {
            return [
              {
                id: VIRTUAL_LOCATED_DATASET_ID,
                name: "virtual-places",
                sourceType: "virtual",
                workspaceId: LOCATED_WORKSPACE_ID,
              },
            ];
          }
          if (id === LOCATED_DATASET_ID) {
            return [
              {
                id: LOCATED_DATASET_ID,
                name: "places",
                sourceType: "csv_file",
                workspaceId: LOCATED_WORKSPACE_ID,
              },
            ];
          }
          return [];
        });
      },
    );
    virtualSourceGetAllMock.mockResolvedValue([
      { datasetId: VIRTUAL_LOCATED_DATASET_ID, rawSql: virtualSql },
    ]);
    csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
    locationSettingsGetByDatasetIdMock.mockImplementation(
      async (params: Readonly<{ datasetId: string }>) => {
        return params.datasetId === LOCATED_DATASET_ID
          ? makeLocationSettingsForTest()
          : undefined;
      },
    );
    runRawQueryMock.mockImplementation(
      async (_sql: string, opts?: { returnType?: string }) => {
        return opts?.returnType === "parquet"
          ? ACQUIRED_PARQUET_BLOB
          : { data: [{ latitude: 51.5237 }] };
      },
    );
    const writeSpy = vi.spyOn(relationCache, "write");
    const onRelationFetched = vi.fn();
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async (rawSql) => {
        return rawSql.includes(VIRTUAL_LOCATED_DATASET_ID)
          ? [VIRTUAL_LOCATED_DATASET_ID]
          : [LOCATED_DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [
          VIRTUAL_LOCATED_DATASET_ID,
          LOCATED_DATASET_ID,
          EXTRA_LEASE_DATASET_ID,
        ];
      },
    });

    await mediator.runQuery({
      rawSql: `SELECT * FROM "${VIRTUAL_LOCATED_DATASET_ID}"`,
      onRelationFetched,
    });

    expect(onRelationFetched.mock.calls).toEqual([
      [LOCATED_DATASET_ID],
      [VIRTUAL_LOCATED_DATASET_ID],
    ]);
    const baseLoad = loadParquetMock.mock.calls.find((call) => {
      return call[0]?.tableName === LOCATED_DATASET_ID;
    })?.[0];
    const virtualLoad = loadParquetMock.mock.calls.find((call) => {
      return call[0]?.tableName === VIRTUAL_LOCATED_DATASET_ID;
    })?.[0];
    expect(baseLoad?.locationJoin).toEqual(
      expect.objectContaining({ lookupRowCount: 1 }),
    );
    expect(virtualLoad).toBeDefined();
    expect(Object.keys(virtualLoad as Record<string, unknown>)).not.toContain(
      "locationJoin",
    );
    expect(baseLoad?.datasetDuckDbLease).toBe(virtualLoad?.datasetDuckDbLease);
    const writeCalls: ReadonlyArray<readonly RelationCacheWrite[]> =
      writeSpy.mock.calls;
    const virtualWrite = writeCalls.find((call) => {
      return call[0]?.identity.relation.id === VIRTUAL_LOCATED_DATASET_ID;
    })?.[0];
    expect(virtualWrite?.identity.definition).toEqual({
      kind: "virtual_sql",
      text: virtualSql,
    });
  });

  it.each([
    ["binding", 401, "cold"],
    ["binding", 403, "cold"],
    ["found", 401, "cold"],
    ["found", 403, "cold"],
    ["binding", 401, "warm"],
    ["binding", 403, "warm"],
    ["found", 401, "warm"],
    ["found", 403, "warm"],
  ] as const)(
    "aborts query without reading cached Parquet bytes on %s HTTP %d (%s)",
    async (target, status, path) => {
      const queryClient = installTimedLocationQueryClient();
      const mediator = await createLocatedWorkspaceMediator({
        relationCache,
        getQueryDependencies: async () => {
          return [LOCATED_DATASET_ID];
        },
      });
      const sql = `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`;
      if (path === "warm") {
        await mediator.runQuery({ rawSql: sql });
        getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 60 * 1000);
      } else {
        await writeCachedLocatedBlob({
          cache: relationCache,
          principal: LOCATED_PRINCIPAL_KEY,
          payload: ACQUIRED_PARQUET_BLOB,
        });
      }
      const readPayloadSpy = vi.spyOn(relationCache, "readPayload");
      loadParquetMock.mockClear();
      runRawQueryMock.mockClear();
      dropTableViewAndFileMock.mockClear();
      const statusError = Object.assign(new Error(`HTTP ${status}`), {
        status,
      });
      if (target === "binding") {
        locationSettingsGetByDatasetIdMock.mockRejectedValue(statusError);
      } else {
        foundLocationsGetAllByDatasetIdMock.mockRejectedValue(statusError);
      }
      const thrown = await mediator.runQuery({ rawSql: sql }).catch((err) => {
        return err as unknown;
      });
      expect(isLocationAuthDeniedError(thrown)).toBe(true);
      expect(thrown).toMatchObject({ status });
      expect(readPayloadSpy).not.toHaveBeenCalled();
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(runRawQueryMock).not.toHaveBeenCalled();
      if (path === "warm") {
        expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
          expect.objectContaining({ tableOrViewName: LOCATED_DATASET_ID }),
        );
      }
      queryClient.clear();
    },
  );
});
