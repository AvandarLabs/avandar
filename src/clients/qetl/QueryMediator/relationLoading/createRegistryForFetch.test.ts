import { beforeEach, describe, expect, it, vi } from "vitest";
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

/**
 * A `runQuery` double that resolves every parquet query with the blob that
 * `resolveQuery` returns.
 */
function _createParquetRunQuery(
  resolveQuery: () => Promise<Blob>,
): QetlRunQuery {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     QetlRunQuery also overloads a js-rows return, which a parquet-only double
     never produces, so TypeScript cannot relate a Blob-returning mock to it */
  return vi.fn(resolveQuery) as unknown as QetlRunQuery;
}

/** The `runParquetQuery` the registry is built with, bound to `runQuery`. */
function _getRunParquetQuery(
  runQuery: QetlRunQuery,
  onRelationFetched?: RelationFetchedListener,
): DefaultRegistryOptions["runParquetQuery"] {
  createRegistryForFetch({
    relationSources: [],
    datasetDuckDbLease: {} as DatasetDuckDbLease,
    runQuery,
    onRelationFetched,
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

    const result = await _getRunParquetQuery(runQuery)({
      rawSql: `SELECT * FROM "${SHEET_ID}"`,
    });

    expect(result).toEqual({ parquetBlob, staleAt: 123_456 });
  });

  it("names no stale-at time when the SQL cannot be analyzed", async () => {
    const runQuery = _createParquetRunQuery(async () => {
      return new Blob(["rows"]);
    });

    const result = await _getRunParquetQuery(runQuery)({
      rawSql: "garbage ((",
    });

    expect(result.staleAt).toBeUndefined();
  });

  it("passes the progress callback to the nested query", async () => {
    const onRelationFetched = vi.fn();
    const runQuery = _createParquetRunQuery(async () => {
      return new Blob(["rows"]);
    });

    await _getRunParquetQuery(
      runQuery,
      onRelationFetched,
    )({
      rawSql: `SELECT * FROM "${SHEET_ID}"`,
    });

    expect(runQuery).toHaveBeenCalledWith(
      expect.objectContaining({ returnType: "parquet", onRelationFetched }),
    );
  });
});
