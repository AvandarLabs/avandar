import { prop } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  DATASET_ID,
  PRINCIPAL_KEY,
  createRunQueryStub,
  getWrapperForRefMock,
  loadParquetMock,
} from "./relationLoading.testFixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { RelationSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

describe("virtual dataset definitions", () => {
  const VIRTUAL_SQL = 'SELECT * FROM "aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa"';

  it("probes a dataset under the definition it was given", async () => {
    const relationCache = createInMemoryRelationCache();
    const probeSpy = vi.spyOn(relationCache, "probe");

    await RelationLoading.probeStorageRelationCache({
      datasetIds: [DATASET_ID],
      neededByDatasetId: {},
      relationCache,
      principalKey: PRINCIPAL_KEY,
      definitionByDatasetId: {
        [DATASET_ID]: { kind: "virtual_sql", text: VIRTUAL_SQL },
      },
    });

    expect(probeSpy.mock.calls[0]?.[0][0]?.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
  });

  it("stores acquired virtual rows under the SQL they were acquired with", async () => {
    getWrapperForRefMock.mockReturnValue({
      acquire: async () => {
        return {
          ref: { kind: "dataset", id: DATASET_ID },
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: 60_000,
        };
      },
    });
    const relationSource = createPartialDoubleForTest<RelationSource>({
      sourceType: "virtual",
      dataset: { id: DATASET_ID, workspaceId: "workspace-1", name: "linked" },
      sourceDataset: { datasetId: DATASET_ID, rawSql: VIRTUAL_SQL },
    });

    const [fetched] = await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [relationSource],
      runQuery: createRunQueryStub(),
    });
    const relationCache = createInMemoryRelationCache();
    const writeSpy = vi.spyOn(relationCache, "write");
    loadParquetMock.mockResolvedValue({});
    await RelationLoading.loadRelationBytes({
      columnReplacements: undefined,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      principalKey: PRINCIPAL_KEY,
      relationCache,
      relations: [fetched!],
      relationsToStore: [fetched!],
    });

    expect(fetched?.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
    expect(fetched?.staleAt).toBeGreaterThan(Date.now());
    expect(writeSpy.mock.calls[0]?.[0].identity.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
  });
});

describe("RelationLoading.fetchRelationBytes progress", () => {
  const SECOND_ID = "aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa" as Dataset.Id;

  function _csvSource(id: Dataset.Id): RelationSource {
    return createPartialDoubleForTest<RelationSource>({
      sourceType: "csv_file",
      dataset: { id, workspaceId: "workspace-1", name: id },
      sourceDataset: { datasetId: id },
    });
  }

  it("reports each dataset once its bytes arrive, in fetch order", async () => {
    const order: string[] = [];
    getWrapperForRefMock.mockReturnValue({
      acquire: async (request: { ref: { id: string } }) => {
        order.push(`acquire ${request.ref.id}`);
        return {
          ref: request.ref,
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: undefined,
        };
      },
    });

    await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [_csvSource(DATASET_ID), _csvSource(SECOND_ID)],
      runQuery: createRunQueryStub(),
      onRelationFetched: (datasetId) => {
        order.push(`fetched ${datasetId}`);
      },
    });

    expect(order).toEqual([
      `acquire ${DATASET_ID}`,
      `fetched ${DATASET_ID}`,
      `acquire ${SECOND_ID}`,
      `fetched ${SECOND_ID}`,
    ]);
  });

  it("still returns every relation when the listener throws", async () => {
    getWrapperForRefMock.mockReturnValue({
      acquire: async (request: { ref: { id: string } }) => {
        return {
          ref: request.ref,
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: undefined,
        };
      },
    });
    const onRelationFetched = vi.fn(() => {
      throw new Error("listener failed");
    });

    const fetched = await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [_csvSource(DATASET_ID), _csvSource(SECOND_ID)],
      runQuery: createRunQueryStub(),
      onRelationFetched,
    });

    expect(fetched.map(prop("datasetId"))).toEqual([DATASET_ID, SECOND_ID]);
    expect(onRelationFetched).toHaveBeenCalledTimes(2);
  });
});

await vi.hoisted(async () => {
  await import("./relationLoading.testFixtures");
});
