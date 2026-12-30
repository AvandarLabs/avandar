import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createRegistryForFetch } from "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  QetlRunQuery,
  RelationFetchedListener,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { DefaultRegistryOptions } from "@/clients/qetl/wrappers/createDefaultRegistry";

const { createDefaultRegistryMock } = vi.hoisted(() => {
  return { createDefaultRegistryMock: vi.fn() };
});

vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return { createDefaultRegistry: createDefaultRegistryMock };
});

const SHEET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const VIRTUAL_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const OUTER_VIRTUAL_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;

/**
 * A `runQuery` double that resolves every parquet query with the blob that
 * `resolveQuery` returns.
 */
function _createParquetRunQuery(
  resolveQuery: () => Promise<Blob>,
): QetlRunQuery {
  return createPartialDoubleForTest<QetlRunQuery>(vi.fn(resolveQuery));
}

/** The `runParquetQuery` the registry is built with, bound to `runQuery`. */
function _getRunParquetQuery({
  runQuery,
  onRelationFetched,
  acquiringDatasetIds,
}: {
  runQuery: QetlRunQuery;
  onRelationFetched?: RelationFetchedListener;
  acquiringDatasetIds?: readonly Dataset.Id[];
}): DefaultRegistryOptions["runParquetQuery"] {
  createRegistryForFetch({
    relationSources: [],
    datasetDuckDbLease: {} as DatasetDuckDbLease,
    runQuery,
    onRelationFetched,
    acquiringDatasetIds,
  });
  const options = createDefaultRegistryMock.mock
    .calls[0]?.[0] as DefaultRegistryOptions;
  return options.runParquetQuery;
}

beforeEach(() => {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
});

describe("createRegistryForFetch runParquetQuery", () => {
  it("returns the nested query's rows with its dependencies' earliest stale-at time", async () => {
    const parquetBlob = new Blob(["rows"]);
    const runQuery = _createParquetRunQuery(async () => {
      // The nested query loads the Sheet, which records when it goes stale.
      QueryableRelationColumns.remember({
        datasetId: SHEET_ID,
        columns: "all",
        staleAt: 123_456,
      });
      return parquetBlob;
    });

    const result = await _getRunParquetQuery({ runQuery })({
      rawSql: `SELECT * FROM "${SHEET_ID}"`,
      datasetId: VIRTUAL_ID,
    });

    expect(result).toEqual({ parquetBlob, staleAt: 123_456 });
  });

  it("names no stale-at time when the SQL cannot be analyzed", async () => {
    const runQuery = _createParquetRunQuery(async () => {
      return new Blob(["rows"]);
    });

    const result = await _getRunParquetQuery({ runQuery })({
      rawSql: "garbage ((",
      datasetId: VIRTUAL_ID,
    });

    expect(result.staleAt).toBeUndefined();
  });

  it("passes the progress callback to the nested query", async () => {
    const onRelationFetched = vi.fn();
    const runQuery = _createParquetRunQuery(async () => {
      return new Blob(["rows"]);
    });

    await _getRunParquetQuery({
      runQuery,
      onRelationFetched,
    })({
      rawSql: `SELECT * FROM "${SHEET_ID}"`,
      datasetId: VIRTUAL_ID,
    });

    expect(runQuery).toHaveBeenCalledWith(
      expect.objectContaining({ returnType: "parquet", onRelationFetched }),
    );
  });

  it("adds the dataset being acquired to the chain the nested query carries", async () => {
    const runQuery = _createParquetRunQuery(async () => {
      return new Blob(["rows"]);
    });

    await _getRunParquetQuery({
      runQuery,
      acquiringDatasetIds: [OUTER_VIRTUAL_ID],
    })({
      rawSql: `SELECT * FROM "${SHEET_ID}"`,
      datasetId: VIRTUAL_ID,
    });

    expect(runQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        acquiringDatasetIds: [OUTER_VIRTUAL_ID, VIRTUAL_ID],
      }),
    );
  });
});
