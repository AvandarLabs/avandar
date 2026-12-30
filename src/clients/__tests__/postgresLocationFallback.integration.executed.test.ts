/**
 * Executed Node DuckDB end-to-end integration proof for Postgres edge CSV
 * fallback: fake authenticated edge response -> real wrapper and CSV reader ->
 * real Node DuckDB explicit VARCHAR CSV ingest -> Parquet -> real replacement
 * and view builders (including physical-header filtering for `"all"`) -> real
 * SELECT output, recovery, bound success, unbound same-name columns, and safe
 * errors on explicit unavailable outputs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createExecutedPostgresMediator,
  datasetColumnGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  loadCsvSpy,
  locationSettingsGetByDatasetIdMock,
  PG_BOUND_CATALOG_COLUMNS,
  PG_FOUND_LOCATION,
  PG_LOCATION_BINDING,
  resetExecutedPostgresFallbackState,
  runWithExecutedPostgresDuckDb,
  stubAuthenticatedPostgresEdgeCsv,
} from "@/clients/__tests__/postgresLocationFallback.executed.mocks";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PostgresNodeDuckDbHarness } from "@/clients/__tests__/postgresLocationFallback.executed.fixtures";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

type EdgeRequest = Readonly<{ url: string; authorization: string | undefined }>;

const PG_EDGE_ROWS_URL = [
  "https://project.supabase.co/functions/v1",
  `/connectors/postgres/datasets/${LOCATED_DATASET_ID}/rows`,
].join("");
const PHYSICAL_ONLY_CSV = "id,zip_code,latitude\r\n1,02134,real\r\n";
const UNBOUND_SAME_NAME_CSV = [
  "id,zip_code,latitude,longitude,location_match",
  "1,02134,north,west,exact_source",
].join("\r\n");
const RECOVERED_SELECT_SQL = [
  'SELECT "id", "zip_code", "latitude",',
  '"lat_renamed", "lng_renamed", "match_renamed"',
  `FROM "${LOCATED_DATASET_ID}"`,
].join(" ");
const EXPECTED_RECOVERED_ROWS = [
  {
    id: 1,
    zip_code: "02134",
    latitude: "real",
    lat_renamed: 42.3539,
    lng_renamed: -71.1337,
    match_renamed: "postal_code",
  },
];
const UNBOUND_SAME_NAME_COLUMNS: readonly DatasetColumn.T[] = [
  ...PG_BOUND_CATALOG_COLUMNS.slice(0, 3),
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333324" as DatasetColumn.Id,
    originalName: "longitude",
    detectedDataType: "VARCHAR",
    columnIdx: 3,
  }),
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333325" as DatasetColumn.Id,
    originalName: "location_match",
    detectedDataType: "VARCHAR",
    columnIdx: 4,
  }),
];

function _findCreateViewSql(
  options: Readonly<{ executedSql: readonly string[]; tableName: string }>,
): string | undefined {
  return [...options.executedSql].reverse().find((sql) => {
    return sql.startsWith(`CREATE VIEW IF NOT EXISTS "${options.tableName}"`);
  });
}

function _findReadCsvSql(executedSql: readonly string[]): string | undefined {
  return executedSql.find((sql) => {
    return sql.includes("read_csv(");
  });
}

function _assertAuthenticatedPhysicalEdgeRequests(
  requests: readonly EdgeRequest[],
): void {
  expect(requests).toEqual([
    { url: PG_EDGE_ROWS_URL, authorization: "Bearer test-access-token" },
  ]);
  const requestUrl = requests[0]!.url;
  [
    "lat_renamed",
    "lng_renamed",
    "match_renamed",
    "latitude_2",
    "longitude",
    "location_match",
  ].forEach((outputName) => {
    expect(requestUrl).not.toContain(outputName);
  });
}

async function _readCachedParquetHeaders(
  options: Readonly<{
    harness: PostgresNodeDuckDbHarness;
    relationCache: InMemoryRelationCache;
  }>,
): Promise<string[]> {
  const { hits } = await options.relationCache.probe([
    {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
      columns: "all",
    },
  ]);
  const payload = await options.relationCache.readPayload(hits[0]!.entry);
  return await options.harness.describeParquetBlob(payload!);
}

async function _readViewColumnTypes(
  harness: PostgresNodeDuckDbHarness,
): Promise<Record<string, string>> {
  const schema = await harness.readRows(`DESCRIBE "${LOCATED_DATASET_ID}"`);
  return Object.fromEntries(
    schema.map((column) => {
      return [String(column.column_name), String(column.column_type)] as const;
    }),
  );
}

function _assertDegradedViewSql(executedSql: readonly string[]): void {
  const readCsvSql = _findReadCsvSql(executedSql);
  expect(readCsvSql).toContain(
    "columns={'id': 'VARCHAR','zip_code': 'VARCHAR','latitude': 'VARCHAR'}",
  );
  expect(readCsvSql).not.toContain("latitude_2");
  expect(readCsvSql).not.toContain("longitude");
  expect(readCsvSql).not.toContain("location_match");

  const viewSql = _findCreateViewSql({
    executedSql,
    tableName: LOCATED_DATASET_ID,
  });
  expect(viewSql).toContain('TRY_CAST("id" AS BIGINT) AS "id"');
  [
    "latitude_2",
    "lat_renamed",
    "longitude",
    "lng_renamed",
    "location_match",
    "match_renamed",
    "ava_geo_",
  ].forEach((forbiddenToken) => {
    expect(viewSql).not.toContain(forbiddenToken);
  });
}

async function _assertDegradedFallback(
  options: Readonly<{
    harness: PostgresNodeDuckDbHarness;
    mediator: IQueryMediator;
    relationCache: InMemoryRelationCache;
    requests: readonly EdgeRequest[];
  }>,
): Promise<void> {
  const { harness, mediator, relationCache, requests } = options;
  const degraded = await mediator.runQuery({
    rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
  });
  expect(degraded.data).toEqual([
    { id: 1, zip_code: "02134", latitude: "real" },
  ]);
  expect(await _readViewColumnTypes(harness)).toEqual({
    id: "BIGINT",
    zip_code: "VARCHAR",
    latitude: "VARCHAR",
  });
  expect(await _readCachedParquetHeaders({ harness, relationCache })).toEqual([
    "id",
    "zip_code",
    "latitude",
  ]);
  _assertDegradedViewSql(harness.executedSql);
  _assertAuthenticatedPhysicalEdgeRequests(requests);
  expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
  expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
}

async function _assertSafeUnavailableOutputError(
  options: Readonly<{ mediator: IQueryMediator; secretSettingsToken: string }>,
): Promise<void> {
  const unavailableError = await options.mediator
    .runQuery({ rawSql: `SELECT "lat_renamed" FROM "${LOCATED_DATASET_ID}"` })
    .catch((error: unknown) => {
      return error;
    });
  expect(unavailableError).toBeInstanceOf(Error);
  const unavailableMessage = (unavailableError as Error).message;
  expect(unavailableMessage).toContain("lat_renamed");
  expect(unavailableMessage).not.toContain(options.secretSettingsToken);
  expect(unavailableMessage).not.toContain("02134");
  expect(unavailableMessage).not.toContain("real");
  expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
}

beforeEach(() => {
  resetExecutedPostgresFallbackState();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("Postgres CSV location fallback end-to-end, executed", () => {
  it("loads physical text latitude and numeric id on cold settings outage, rejects unavailable output safely, and recovers on later binding read", async () => {
    await runWithExecutedPostgresDuckDb(async ({ harness, relationCache }) => {
      const secretSettingsToken = "SETTINGS_OUTAGE_SECRET_TOKEN";
      locationSettingsGetByDatasetIdMock.mockRejectedValue(
        new Error(secretSettingsToken),
      );
      const { requests } = stubAuthenticatedPostgresEdgeCsv(PHYSICAL_ONLY_CSV);
      const mediator = await createExecutedPostgresMediator(relationCache);

      await _assertDegradedFallback({
        harness,
        mediator,
        relationCache,
        requests,
      });
      await _assertSafeUnavailableOutputError({
        mediator,
        secretSettingsToken,
      });

      locationSettingsGetByDatasetIdMock.mockResolvedValue(PG_LOCATION_BINDING);
      foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
        PG_FOUND_LOCATION,
      ]);

      const recovered = await mediator.runQuery({
        rawSql: RECOVERED_SELECT_SQL,
      });

      expect(recovered.data).toEqual(EXPECTED_RECOVERED_ROWS);
      expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledTimes(1);
      expect(requests).toHaveLength(1);
    });
  });

  it("joins bound renamed outputs while keeping physical text latitude, numeric id cast, and no output-column source request", async () => {
    await runWithExecutedPostgresDuckDb(async ({ harness, relationCache }) => {
      const { requests } = stubAuthenticatedPostgresEdgeCsv(PHYSICAL_ONLY_CSV);
      const mediator = await createExecutedPostgresMediator(relationCache);

      const narrowOutput = await mediator.runQuery({
        rawSql: `SELECT "lat_renamed" FROM "${LOCATED_DATASET_ID}"`,
      });

      expect(narrowOutput.data).toEqual([{ lat_renamed: 42.3539 }]);
      _assertAuthenticatedPhysicalEdgeRequests(requests);

      const full = await mediator.runQuery({ rawSql: RECOVERED_SELECT_SQL });

      expect(full.data).toEqual(EXPECTED_RECOVERED_ROWS);
      const joinedViewSql = _findCreateViewSql({
        executedSql: harness.executedSql,
        tableName: LOCATED_DATASET_ID,
      });
      expect(joinedViewSql).toContain(`ava_geo_${LOCATED_DATASET_ID}`);
      expect(joinedViewSql).toContain('TRY_CAST("id" AS BIGINT) AS "id"');
      expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
    });
  });

  it("preserves unbound physical columns named latitude, longitude, and location_match without guessing or slicing", async () => {
    await runWithExecutedPostgresDuckDb(async ({ harness, relationCache }) => {
      locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
      datasetColumnGetAllMock.mockResolvedValue([...UNBOUND_SAME_NAME_COLUMNS]);
      stubAuthenticatedPostgresEdgeCsv(`${UNBOUND_SAME_NAME_CSV}\r\n`);
      const mediator = await createExecutedPostgresMediator(relationCache);

      const result = await mediator.runQuery({
        rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
      });

      expect(result.data).toEqual([
        {
          id: 1,
          zip_code: "02134",
          latitude: "north",
          longitude: "west",
          location_match: "exact_source",
        },
      ]);
      const expectedColumnsClause = [
        "columns={'id': 'VARCHAR','zip_code': 'VARCHAR'",
        "'latitude': 'VARCHAR','longitude': 'VARCHAR'",
        "'location_match': 'VARCHAR'}",
      ].join(",");
      expect(_findReadCsvSql(harness.executedSql)).toContain(
        expectedColumnsClause,
      );
      expect(
        _findCreateViewSql({
          executedSql: harness.executedSql,
          tableName: LOCATED_DATASET_ID,
        }),
      ).not.toContain("ava_geo_");
      expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
      expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
    });
  });

  it("parses a header-only Postgres CSV and preserves the existing zero-row acquisition policy", async () => {
    await runWithExecutedPostgresDuckDb(async ({ relationCache }) => {
      locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
      stubAuthenticatedPostgresEdgeCsv("id,zip_code,latitude\r\n");
      const mediator = await createExecutedPostgresMediator(relationCache);

      await expect(
        mediator.runQuery({ rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"` }),
      ).rejects.toThrow("CSV load produced zero rows");

      expect(loadCsvSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          columns: [
            ["id", "VARCHAR"],
            ["zip_code", "VARCHAR"],
            ["latitude", "VARCHAR"],
          ],
        }),
      );
    });
  });
});
