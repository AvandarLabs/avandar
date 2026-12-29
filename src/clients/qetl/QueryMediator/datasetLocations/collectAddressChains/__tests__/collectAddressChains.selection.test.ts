/**
 * Unit tests for `collectAddressChains` selection and catalog validation:
 * virtual sources, invalid column counts/names, generated outputs, kept
 * copies, broken bindings, explicit repair/preview, and unbound datasets.
 */

import { promiseMapSequential } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorColumnsForTest,
  makeCollectorDatasetForTest,
  makeFiveKeyDistinctAddresses,
  makeLocationSettingsForTest,
  makeWorkspaceRunnerOptionsForTest,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { CollectorCatalogMocks } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import type * as duckdb from "@duckdb/duckdb-wasm";

const {
  datasetGetByIdMock,
  readDistinctAddressesMock,
  runRawQueryMock,
  withConnectionMock,
} = vi.hoisted(() => {
  return {
    datasetGetByIdMock: vi.fn(),
    readDistinctAddressesMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    withConnectionMock: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetClient: buildCachedClientMock({
      clientName: "DatasetClient",
      methods: { getById: datasetGetByIdMock },
    }),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: vi.fn(),
      readDistinctAddresses: readDistinctAddressesMock,
      runRawQuery: runRawQueryMock,
      withConnection: withConnectionMock,
    },
  };
});

let getColumnsMock: CollectorCatalogMocks["getColumnsMock"];
let getBindingMock: CollectorCatalogMocks["getBindingMock"];
let getFoundMock: CollectorCatalogMocks["getFoundMock"];

function _assertZeroSql(runQuerySpy: ReturnType<typeof vi.fn>): void {
  expect(runQuerySpy).not.toHaveBeenCalled();
  expect(withConnectionMock).not.toHaveBeenCalled();
  expect(runRawQueryMock).not.toHaveBeenCalled();
  expect(readDistinctAddressesMock).not.toHaveBeenCalled();
}

beforeEach(() => {
  resetCollectorTestState();
  ({ getColumnsMock, getBindingMock, getFoundMock } =
    setupCollectorCatalogMocks());
  datasetGetByIdMock.mockResolvedValue(makeCollectorDatasetForTest());
  withConnectionMock.mockImplementation(
    async (cb: (conn: duckdb.AsyncDuckDBConnection) => Promise<unknown>) => {
      return await cb(createStubDuckDbConnection());
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: [
      { column_name: "street" },
      { column_name: "city" },
      { column_name: "notes" },
    ],
  });
  readDistinctAddressesMock.mockResolvedValue(makeFiveKeyDistinctAddresses());
});

afterEach(() => {
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("collectAddressChains selection and catalog validation", () => {
  it("rejects virtual sources, invalid counts, duplicates, unknown names, generated outputs, and kept copies with zero SQL", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    datasetGetByIdMock.mockResolvedValueOnce(
      makeCollectorDatasetForTest({ sourceType: "virtual" }),
    );
    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street"],
          countryName: "United Kingdom",
          onlyMissing: false,
        },
      }),
    ).rejects.toThrow(/virtual/i);

    const copyBindingId =
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as DictionaryBinding.Id;
    getColumnsMock.mockResolvedValue([
      ...makeCollectorColumnsForTest().map((column) => {
        return column.originalName === "street"
          ? { ...column, name: "Street Display" }
          : column;
      }),
      makeLocatedColumnForTest({
        id: "33333333-3333-4333-8333-333333333307" as DatasetColumn.Id,
        originalName: "city_copy_raw",
        name: "city_original",
        dictionaryBindingId: copyBindingId,
        columnIdx: 6,
      }),
    ]);

    const invalidSelections: ReadonlyArray<readonly string[]> = [
      [],
      ["c1", "c2", "c3", "c4", "c5", "c6", "c7"],
      ["street", "street"],
      ["unknown_col"],
      ["Street Display"],
      ["latitude"],
      ["longitude"],
      ["location_match"],
      ["city_copy_raw"],
      ["city_original"],
    ];

    await promiseMapSequential(invalidSelections, async (selection) => {
      await expect(
        collectAddressChains({
          runnerOptions,
          runQuery,
          collectOptions: {
            datasetId: LOCATED_DATASET_ID,
            addressColumnOriginalNames: selection,
            countryName: "United Kingdom",
            onlyMissing: false,
          },
        }),
      ).rejects.toThrow();
    });

    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street"],
          countryName: "United Kingdom",
          onlyMissing: false,
          limit: -1,
        },
      }),
    ).rejects.toThrow(/limit/i);

    expect(getFoundMock).not.toHaveBeenCalled();
    _assertZeroSql(runQuerySpy);
  });

  it("refuses silently shortening a broken binding while permitting repair or preview without old attempts", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const brokenColumns = makeCollectorColumnsForTest().filter((column) => {
      return column.id !== LOCATED_STREET_COLUMN_ID;
    });
    getColumnsMock.mockResolvedValue(brokenColumns);

    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street", "city"],
          countryName: "United Kingdom",
          onlyMissing: true,
        },
      }),
    ).rejects.toThrow();
    expect(getFoundMock).not.toHaveBeenCalled();
    _assertZeroSql(runQuerySpy);

    const repairResult = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    expect(repairResult.missingAddressCount).toBe(5);
    expect(getFoundMock).not.toHaveBeenCalled();

    AvaQueryClient.clear();
    getColumnsMock.mockResolvedValue(makeCollectorColumnsForTest());
    const previewResult = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["city", "street"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    expect(previewResult.missingAddressCount).toBe(5);
    expect(getFoundMock).not.toHaveBeenCalled();
  });

  it("skips found reads for unbound datasets and allows stored column named latitude when bound output differs", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    getBindingMock.mockResolvedValueOnce(undefined);

    const unboundResult = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    expect(unboundResult.missingAddressCount).toBe(5);
    expect(getFoundMock).not.toHaveBeenCalled();

    const suffixedCols = [
      makeLocatedColumnForTest({
        id: LOCATED_STREET_COLUMN_ID,
        originalName: "latitude",
        name: "latitude",
        columnIdx: 0,
      }),
      makeLocatedColumnForTest({
        id: LOCATED_CITY_COLUMN_ID,
        originalName: "city",
        name: "city",
        columnIdx: 1,
      }),
      makeLocatedColumnForTest({
        id: LOCATED_LATITUDE_COLUMN_ID,
        originalName: "location_latitude",
        name: "location_latitude",
        columnIdx: 2,
      }),
      makeLocatedColumnForTest({
        id: LOCATED_LONGITUDE_COLUMN_ID,
        originalName: "location_longitude",
        name: "location_longitude",
        columnIdx: 3,
      }),
      makeLocatedColumnForTest({
        id: LOCATED_MATCH_COLUMN_ID,
        originalName: "location_match",
        name: "location_match",
        columnIdx: 4,
      }),
    ];
    AvaQueryClient.clear();
    getColumnsMock.mockResolvedValue(suffixedCols);
    getBindingMock.mockResolvedValue(makeLocationSettingsForTest());
    runRawQueryMock.mockResolvedValue({
      data: [{ column_name: "latitude" }, { column_name: "city" }],
    });

    const result = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["latitude", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    expect(result.missingAddressCount).toBe(2);
    expect(getFoundMock).toHaveBeenCalledTimes(1);
  });
});
