/**
 * Unit tests for `collectAddressChains` totals, deterministic ordering,
 * filtering, limits, chain level construction, `__proto__` safety, and
 * uncapped distinct counts.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CHAINS_PER_JOB } from "$/utils/geocoding/geocoding.constants";
import {
  LOCATED_DATASET_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorDatasetForTest,
  makeFiveKeyDistinctAddresses,
  makeFiveKeyFoundLocations,
  makeWorkspaceRunnerOptionsForTest,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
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

let getBindingMock: CollectorCatalogMocks["getBindingMock"];
let getFoundMock: CollectorCatalogMocks["getFoundMock"];

beforeEach(() => {
  resetCollectorTestState();
  ({ getBindingMock, getFoundMock } = setupCollectorCatalogMocks());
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

describe("collectAddressChains totals and chain selection", () => {
  it("computes full totals before filtering or limiting for missing-only limit 1, unrestricted, limit 0, and unfiltered limit 1", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const base = {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
    };

    const missingLimitOne = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: { ...base, onlyMissing: true, limit: 1 },
    });
    expect(missingLimitOne).toMatchObject({
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
      rowCountByAddressKey: { d: 1 },
    });
    expect(missingLimitOne.rowCountByAddressKey).toEqual({ d: 1 });
    expect(
      missingLimitOne.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual(["d"]);

    const missingAll = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: { ...base, onlyMissing: true },
    });
    expect(missingAll).toMatchObject({
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
      rowCountByAddressKey: { d: 1, e: 2 },
    });
    expect(
      missingAll.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual(["d", "e"]);

    const unfilteredAll = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: { ...base, onlyMissing: false },
    });
    expect(unfilteredAll).toMatchObject({
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
      rowCountByAddressKey: { a: 2, b: 1, c: 3, d: 1, e: 2 },
    });
    expect(
      unfilteredAll.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual(["a", "b", "c", "d", "e"]);

    const limitZero = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: { ...base, onlyMissing: false, limit: 0 },
    });
    expect(limitZero).toEqual({
      chains: [],
      rowCountByAddressKey: {},
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
    });

    const unfilteredLimitOne = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: { ...base, onlyMissing: false, limit: 1 },
    });
    expect(unfilteredLimitOne).toMatchObject({
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
      rowCountByAddressKey: { a: 2 },
    });
    expect(
      unfilteredLimitOne.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual(["a"]);
  });

  it("handles all-blank, empty, and all-attempted datasets accurately", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const base = {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
    };

    readDistinctAddressesMock.mockResolvedValueOnce({
      rowCount: 4,
      addresses: [],
    });
    expect(
      await collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: base,
      }),
    ).toEqual({
      chains: [],
      rowCountByAddressKey: {},
      rowCount: 4,
      distinctAddressCount: 0,
      missingAddressCount: 0,
    });

    readDistinctAddressesMock.mockResolvedValueOnce({
      rowCount: 0,
      addresses: [],
    });
    expect(
      await collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: base,
      }),
    ).toEqual({
      chains: [],
      rowCountByAddressKey: {},
      rowCount: 0,
      distinctAddressCount: 0,
      missingAddressCount: 0,
    });

    getFoundMock.mockResolvedValue([
      ...makeFiveKeyFoundLocations(),
      makeFoundLocationForTest({
        id: "55555555-5555-4555-8555-555555555514" as GeocodedAddress.Id,
        addressKey: "d",
        addressText: "D",
      }),
      makeFoundLocationForTest({
        id: "55555555-5555-4555-8555-555555555515" as GeocodedAddress.Id,
        addressKey: "e",
        addressText: "E",
      }),
    ]);
    await AvaQueryClient.invalidateQueries();
    const allAttempted = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: base,
    });
    expect(allAttempted).toEqual({
      chains: [],
      rowCountByAddressKey: {},
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 0,
    });
  });

  it("builds levels 1 and 2 with country appended for blank leading part and keeps __proto__ safe without capping distinct counts", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    getBindingMock.mockResolvedValue(undefined);

    readDistinctAddressesMock.mockResolvedValueOnce({
      rowCount: 5,
      addresses: [
        {
          addressKey: "york, england",
          addressText: "York, England",
          parts: ["", "York", "England"],
          rowCount: 2,
        },
        {
          addressKey: "__proto__",
          addressText: "__proto__",
          parts: ["__proto__", "", ""],
          rowCount: 3,
        },
      ],
    });
    const result = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city", "notes"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    });
    expect(
      result.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual(["__proto__", "york, england"]);
    expect(result.chains[1]?.levels).toEqual([
      { level: 1, text: "York, England, United Kingdom" },
      { level: 2, text: "England, United Kingdom" },
    ]);
    expect(Object.getPrototypeOf(result.rowCountByAddressKey)).toBe(
      Object.prototype,
    );
    expect(
      Object.getOwnPropertyDescriptor(result.rowCountByAddressKey, "__proto__")
        ?.value,
    ).toBe(3);

    const uncappedCount = MAX_CHAINS_PER_JOB + 5;
    readDistinctAddressesMock.mockResolvedValueOnce({
      rowCount: uncappedCount,
      addresses: Array.from({ length: uncappedCount }, (_unused, index) => {
        const key = `k${String(index).padStart(5, "0")}`;
        return { addressKey: key, addressText: key, parts: [key], rowCount: 1 };
      }),
    });
    const uncapped = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street"],
        countryName: "United Kingdom",
        onlyMissing: true,
        limit: 2,
      },
    });
    expect(uncapped.distinctAddressCount).toBe(uncappedCount);
    expect(uncapped.missingAddressCount).toBe(uncappedCount);
    expect(uncapped.chains).toHaveLength(2);
  });

  it("preserves distinct address keys exceeding 2000 UTF-8 bytes without truncation or merging", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    getBindingMock.mockResolvedValue(undefined);

    const sharedPrefix = "a".repeat(2_000);
    const firstKey = `${sharedPrefix}_alpha`;
    const secondKey = `${sharedPrefix}_beta`;
    readDistinctAddressesMock.mockResolvedValueOnce({
      rowCount: 5,
      addresses: [
        {
          addressKey: secondKey,
          addressText: secondKey,
          parts: [secondKey],
          rowCount: 3,
        },
        {
          addressKey: firstKey,
          addressText: firstKey,
          parts: [firstKey],
          rowCount: 2,
        },
      ],
    });

    const result = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });

    expect(
      result.chains.map((chain) => {
        return chain.addressKey;
      }),
    ).toEqual([firstKey, secondKey]);
    expect(result.rowCountByAddressKey).toEqual(
      Object.fromEntries([
        [firstKey, 2],
        [secondKey, 3],
      ]),
    );
    expect(result.rowCount).toBe(5);
    expect(result.distinctAddressCount).toBe(2);
    expect(result.missingAddressCount).toBe(2);
  });
});
