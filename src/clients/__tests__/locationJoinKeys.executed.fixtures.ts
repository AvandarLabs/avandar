/**
 * Shared real Node DuckDB harness and fixtures for the `locationJoinKeys`
 * collection-to-join cross-check integration suite, executing production
 * `readDistinctAddresses` and `loadParquetIntoDuckDb` (including
 * `createJoinedParquetViews` and `createRawValuesParquetView`).
 */

import { Model } from "@avandar/models";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createNodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import { createApplicationDuckDb } from "@/clients/dashboards/DashboardSliceBuilder/__tests__/DashboardSliceBuilder.executed.helpers";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { createDuckDbParquetMethods } from "@/clients/DuckDbClient/duckDbClientMethods";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import {
  getRawValuesViewName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
  LocationLookup,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DistinctAddresses } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type { ILogger } from "@avandar/logger";

/** Plain DuckDB row object returned by executed integration queries. */
export type ExecutedRowRecord = Record<string, unknown>;

type Replacements = DuckDbLoadParquetOptions["columnReplacements"];

/** Configuration for one executed collection-and-join cross-check scenario. */
export type LocationJoinKeysScenarioConfig = {
  datasetId: Dataset.Id;
  storedSql: string;
  addressColumns: readonly string[];
  columnReplacements?: Replacements;
  /**
   * The engine behind the collecting read. `native` (the default) is the Node
   * driver. `arrow` is the app's DuckDB-Wasm engine, whose results are decoded
   * from Arrow.
   */
  collectionMode?: "native" | "arrow";
  buildFoundRows: (
    collected: Readonly<DistinctAddresses>,
  ) => GeocodedAddress.T[];
};

/** Collected addresses plus production public, row-numbered, and raw views. */
export type LocationJoinKeysCrossCheckResult = {
  collected: DistinctAddresses;
  publicRows: ExecutedRowRecord[];
  numberedRows: ExecutedRowRecord[];
  publicSchema: ExecutedRowRecord[];
  numberedSchema: ExecutedRowRecord[];
  rawSchema: ExecutedRowRecord[];
  rawRows: ExecutedRowRecord[];
  /**
   * Every `ava_raw_` value as the hex of its UTF-8 text. The Node driver drops
   * a byte order mark that starts a value, so `rawRows` cannot show one.
   */
  rawHexRows: ExecutedRowRecord[];
};

const WORKSPACE_ID = "10000000-0000-4000-8000-000000000001" as Workspace.Id;
const DEFAULT_DATASET_ID = "20000000-0000-4000-8000-000000000001" as Dataset.Id;
const NO_PRECISION_META = {
  precision: undefined,
  matchedLevel: undefined,
  confidence: undefined,
} as const;
const DEFAULT_LOCATION_OUTPUTS = {
  latitude: "latitude",
  longitude: "longitude",
  locationMatch: "location_match",
} as const;

/** Ordered stored address column names for the core cross-check fixture. */
export const CORE_ADDRESS_COLUMNS = ["house_number", "street", "city"] as const;

/**
 * Six-row stored fixture with two matching normalized keys, one positional
 * blank key, one all-blank row, one not-found row, and one unknown row.
 */
export const CORE_STORED_SQL = `SELECT * FROM (VALUES
  (1, 12, '  MaIN' || chr(9) || ' St ', ' YORK '),
  (2, 12, 'main  st', 'york'),
  (3, NULL::INTEGER, '', 'York'),
  (4, NULL::INTEGER, NULL::VARCHAR, ' ' || chr(9) || ' '),
  (5, 789, 'Ghost Rd', 'Quito'),
  (6, 999, 'Unseen Ln', 'Cusco')
) AS t(row_id, house_number, street, city)`;

/** Expected `(row_id, latitude, longitude, location_match)` tuples for core. */
export const EXPECTED_CORE_OUTCOMES = [
  [1, 53.9591, -1.0815, "address"],
  [2, 53.9591, -1.0815, "address"],
  [3, 53.96, -1.08, LOCATION_MATCH_PLACED_BY_HAND],
  [4, null, null, null],
  [5, null, null, LOCATION_MATCH_NOT_FOUND],
  [6, null, null, null],
] as const;

const CITY_CONVERSION: ColumnConversion.T = {
  datasetColumnId: "col-city",
  direction: "decode",
  pairs: [
    {
      code: "York",
      label: "North Yorkshire",
      acceptedSpellings: ["YORK", "york", " YORK "],
      isMissing: false,
    },
    {
      code: "Quito",
      label: "Pichincha",
      acceptedSpellings: [],
      isMissing: false,
    },
  ],
  isOrdered: false,
  overrides: [],
  keepsOriginalAs: "city_original",
  outputDataType: "varchar",
  inputDataType: undefined,
};

/** Rename, retype, and dictionary replacements over the core address fields. */
export const ADDRESS_PROJECTION_REPLACEMENTS: NonNullable<Replacements> = {
  house_number: { alias: "building_code", dataType: "VARCHAR" },
  street: { alias: "street_display" },
  city: { valueMapping: CITY_CONVERSION },
};

const CORE_FOUND_OVERRIDES: Readonly<
  Record<string, Partial<GeocodedAddress.T> & { id: GeocodedAddress.Id }>
> = {
  "12, main st, york": {
    id: "60000000-0000-4000-8000-000000000001" as GeocodedAddress.Id,
    latitude: 53.9591,
    longitude: -1.0815,
  },
  york: {
    id: "60000000-0000-4000-8000-000000000002" as GeocodedAddress.Id,
    source: "manual",
    latitude: 53.96,
    longitude: -1.08,
    ...NO_PRECISION_META,
  },
  "789, ghost rd, quito": {
    id: "60000000-0000-4000-8000-000000000003" as GeocodedAddress.Id,
    status: "not_found",
    latitude: undefined,
    longitude: undefined,
    ...NO_PRECISION_META,
  },
};

async function _readProductionViews(
  options: Readonly<{ datasetId: Dataset.Id; harness: NodeDuckDbHarness }>,
): Promise<Omit<LocationJoinKeysCrossCheckResult, "collected">> {
  const { datasetId, harness } = options;
  const publicView = quoteSqlIdentifier(datasetId);
  const rowsView = quoteSqlIdentifier(getRowNumberedViewName(datasetId));
  const rawView = quoteSqlIdentifier(getRawValuesViewName(datasetId));
  return {
    publicRows: await harness.readRows(
      `SELECT * FROM ${publicView} ORDER BY row_id`,
    ),
    numberedRows: await harness.readRows(
      `SELECT * FROM ${rowsView} ORDER BY file_row_number`,
    ),
    publicSchema: await harness.readRows(`DESCRIBE ${publicView}`),
    numberedSchema: await harness.readRows(`DESCRIBE ${rowsView}`),
    rawSchema: await harness.readRows(`DESCRIBE ${rawView}`),
    rawRows: await harness.readRows(`SELECT * FROM ${rawView} ORDER BY row_id`),
    rawHexRows: await harness.readRows(
      `SELECT hex(CAST(COLUMNS(*) AS VARCHAR))
      FROM (SELECT * FROM ${rawView} ORDER BY row_id)`,
    ),
  };
}

/**
 * Runs `operation` with the production raw query path over a local DuckDB-Wasm
 * engine that holds the scenario's stored rows, so text goes through real Arrow
 * vectors and `arrowTableToJS`.
 */
async function _withArrowRawQuery<Result>(
  options: Readonly<{
    config: LocationJoinKeysScenarioConfig;
    operation: (
      runRawQuery: NodeDuckDbHarness["runRawQuery"],
    ) => Promise<Result>;
  }>,
): Promise<Result> {
  const { datasetId, storedSql } = options.config;
  const appDb = await createApplicationDuckDb();
  const connection = appDb.connect();
  try {
    // The packaged engine has no Parquet reader and would download one. With
    // extension loading off, this macro answers `read_parquet` instead.
    [
      "SET autoinstall_known_extensions = false",
      "SET autoload_known_extensions = false",
      `CREATE TABLE ${quoteSqlIdentifier(datasetId)} AS ${storedSql}`,
      `CREATE MACRO read_parquet(file_name) AS TABLE
        SELECT * FROM query_table(file_name)`,
    ].forEach((sql) => {
      connection.query(sql);
    });
    const client = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => {
        return connection;
      },
      closeConnection: async () => {},
      logger: createPartialDoubleForTest<ILogger>({
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      }),
    });
    return await options.operation((queryString, queryOptions = {}) => {
      return runDuckDbRawQuery({ client, queryString, options: queryOptions });
    });
  } finally {
    connection.close();
    appDb.reset();
  }
}

async function _collectDistinctAddresses(
  options: Readonly<{
    config: LocationJoinKeysScenarioConfig;
    datasetDuckDbLease: DatasetDuckDbLease;
    runRawQuery: NodeDuckDbHarness["runRawQuery"];
  }>,
): Promise<DistinctAddresses> {
  const parquetMethods = createDuckDbParquetMethods(() => {
    return createPartialDoubleForTest<DuckDbClientOperations>({
      runRawQuery: options.runRawQuery,
    });
  });
  return await parquetMethods.readDistinctAddresses({
    tableName: options.config.datasetId,
    addressColumnOriginalNames: options.config.addressColumns,
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
}

async function _runLeasedCrossCheck(
  options: Readonly<{
    config: LocationJoinKeysScenarioConfig;
    datasetDuckDbLease: DatasetDuckDbLease;
    harness: NodeDuckDbHarness;
    parquetBlob: Blob;
  }>,
): Promise<LocationJoinKeysCrossCheckResult> {
  const { config, datasetDuckDbLease, harness, parquetBlob } = options;
  await harness.loadParquet({
    tableName: config.datasetId,
    blob: parquetBlob,
    datasetDuckDbLease,
  });
  const collect = (runRawQuery: NodeDuckDbHarness["runRawQuery"]) => {
    return _collectDistinctAddresses({
      config,
      datasetDuckDbLease,
      runRawQuery,
    });
  };
  const collected =
    config.collectionMode === "arrow"
      ? await _withArrowRawQuery({ config, operation: collect })
      : await collect(harness.runRawQuery);
  const foundRows = config.buildFoundRows(collected);
  const lookupCsvText = LocationLookup.buildCsvText(foundRows);
  await harness.loadParquet({
    tableName: config.datasetId,
    blob: parquetBlob,
    columnReplacements: config.columnReplacements,
    datasetDuckDbLease,
    locationJoin: {
      addressKeySql: LocationJoinSql.buildRowAddressKeySql(
        config.addressColumns,
      ),
      lookupCsvText,
      lookupRowCount: foundRows.length,
      outputColumnNames: DEFAULT_LOCATION_OUTPUTS,
    },
  });
  return {
    collected,
    ...(await _readProductionViews({ datasetId: config.datasetId, harness })),
  };
}

/** Builds a `GeocodedAddress.T` fixture row for cross-check tests. */
export function makeFoundLocationFixture(
  overrides: Readonly<
    Partial<GeocodedAddress.T> & {
      id: GeocodedAddress.Id;
      addressKey: string;
      addressText: string;
    }
  >,
): GeocodedAddress.T {
  return Model.make("GeocodedAddress", {
    datasetId: DEFAULT_DATASET_ID,
    workspaceId: WORKSPACE_ID,
    status: "found",
    source: "provider",
    latitude: 0,
    longitude: 0,
    precision: "address",
    matchedLabel: undefined,
    matchedLevel: 0,
    confidence: 0.95,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });
}

/** Maps collected core rows into provider, manual, and not-found rows. */
export function buildCoreFoundLocationRows(
  collected: Readonly<DistinctAddresses>,
): GeocodedAddress.T[] {
  return collected.addresses.flatMap((row) => {
    const override = CORE_FOUND_OVERRIDES[row.addressKey];
    if (override === undefined) {
      return [];
    }
    return [
      makeFoundLocationFixture({
        ...override,
        addressKey: row.addressKey,
        addressText: row.addressText,
      }),
    ];
  });
}

/**
 * Writes a real Parquet blob, collects distinct addresses through production
 * `readDistinctAddresses`, loads joined views through production
 * `loadParquetIntoDuckDb`, and returns all production view rows and schemas.
 */
export async function runLocationJoinKeysScenario(
  config: Readonly<LocationJoinKeysScenarioConfig>,
): Promise<LocationJoinKeysCrossCheckResult> {
  return await withDuckDb(async (connection) => {
    const harness = await createNodeDuckDbHarness(connection);
    try {
      const parquetBlob = await harness.writeParquetBlobFromSql(
        config.storedSql,
      );
      const { runCoordinatedDatasetDuckDbOperation } = DatasetDuckDbCoordinator;
      return await runCoordinatedDatasetDuckDbOperation({
        datasetIds: [config.datasetId],
        operation: async (datasetDuckDbLease) => {
          return await _runLeasedCrossCheck({
            config,
            datasetDuckDbLease,
            harness,
            parquetBlob,
          });
        },
      });
    } finally {
      resetTrackedLocationLookupsForTest();
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(
        config.datasetId,
      );
      harness.cleanup();
    }
  });
}
