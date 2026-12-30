/** Tests bound location output filtering and pre-read catalog handling. */

import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_DATASET_LOCATIONS } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { QueryClient } from "@tanstack/react-query";

const {
  COLUMNS_QUERY_KEY,
  bindingsGetAllMock,
  codeListsGetAllMock,
  columnsGetAllMock,
} = vi.hoisted(() => {
  return {
    COLUMNS_QUERY_KEY: ["DatasetColumnClient", "getAll", "locations-test"],
    bindingsGetAllMock: vi.fn(),
    codeListsGetAllMock: vi.fn(),
    columnsGetAllMock: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  type QueryCache = Pick<QueryClient, "ensureQueryData" | "fetchQuery">;
  const toGetAll = (read: QueryCache["fetchQuery"]) => {
    return {
      getAll: (params: unknown) => {
        return read({
          queryKey: COLUMNS_QUERY_KEY,
          queryFn: () => {
            return columnsGetAllMock(params);
          },
        });
      },
    };
  };
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: () => {
          return COLUMNS_QUERY_KEY;
        },
      },
      withCache: (queryClient: QueryCache) => {
        return {
          withEnsureQueryData: () => {
            return toGetAll(queryClient.ensureQueryData.bind(queryClient));
          },
          withFetchQuery: () => {
            return toGetAll(queryClient.fetchQuery.bind(queryClient));
          },
        };
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: {
      QueryKeys: {
        getAll: () => {
          return ["DictionaryBindingClient", "getAll", "locations-test"];
        },
      },
      withCache: () => {
        return {
          withFetchQuery: () => {
            return { getAll: bindingsGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", () => {
  return {
    DataDictionaryCodeListClient: {
      QueryKeys: {
        getAll: () => {
          return ["DataDictionaryCodeListClient", "getAll", "locations-test"];
        },
      },
      withCache: () => {
        return {
          withFetchQuery: () => {
            return { getAll: codeListsGetAllMock };
          },
        };
      },
    },
  };
});

const DATASET_ID = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const WORKSPACE_ID = "44444444-4444-4444-8444-444444444444" as Workspace.Id;
const STREET_ID = "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id;
const STREET_ORIG_ID =
  "11111111-1111-4111-8111-111111111112" as DatasetColumn.Id;
const LAT_ID = "11111111-1111-4111-8111-111111111113" as DatasetColumn.Id;
const LNG_ID = "11111111-1111-4111-8111-111111111114" as DatasetColumn.Id;
const MATCH_ID = "11111111-1111-4111-8111-111111111115" as DatasetColumn.Id;
const DICT_BINDING_ID =
  "66666666-6666-4666-8666-666666666666" as DictionaryBinding.Id;
const LIST_ID =
  "55555555-5555-4555-8555-555555555555" as DataDictionaryCodeList.Id;

const STREET_PAIRS: DataDictionaryCodeList.Pair[] = [
  { code: "1", label: "Main St", acceptedSpellings: [], isMissing: false },
];

function _makeColumn(overrides: Partial<DatasetColumn.T>): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: STREET_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    name: "street",
    originalName: "street",
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: 0,
    dictionaryBindingId: undefined,
    ...overrides,
  });
}

function _makeLocationBinding(
  overrides: Partial<DatasetGeocodingBinding.T> = {},
): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: "99999999-9999-4999-8999-999999999999" as DatasetGeocodingBinding.Id,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [STREET_ID],
    latitudeColumnId: LAT_ID,
    longitudeColumnId: LNG_ID,
    matchColumnId: MATCH_ID,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-11-13T00:00:00.000Z",
    consentedBy: "00000000-0000-4000-8000-000000000001" as User.Id,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    ...overrides,
  });
}

function _makeConvertBinding(
  overrides: Partial<DictionaryBinding.T> = {},
): DictionaryBinding.T {
  return Model.make("DictionaryBinding", {
    id: DICT_BINDING_ID,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    datasetColumnId: STREET_ID,
    dictionaryId: "77777777-7777-4777-8777-777777777777" as DataDictionary.Id,
    entryId: "88888888-8888-4888-8888-888888888888" as DataDictionaryEntry.Id,
    codeListId: LIST_ID,
    mode: "convert",
    direction: "decode",
    appliedDictionaryVersion: 1,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    keepsOriginal: true,
    valueOverrides: [],
    pinnedPairs: STREET_PAIRS,
    pinnedIsOrdered: false,
    replacedDataType: "bigint",
    ...overrides,
  });
}

function _makeLocationsCatalog(
  options: Readonly<{
    binding?: DatasetGeocodingBinding.T;
    state?: DatasetLocationsCatalog["stateByDatasetId"][string];
  }> = {},
): DatasetLocationsCatalog {
  const { binding, state = "ready" } = options;
  return {
    ...NO_DATASET_LOCATIONS,
    bindingByDatasetId: binding ? { [DATASET_ID]: binding } : {},
    stateByDatasetId: { [DATASET_ID]: state },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  columnsGetAllMock.mockResolvedValue([]);
  bindingsGetAllMock.mockResolvedValue([]);
  codeListsGetAllMock.mockResolvedValue([]);
});

describe("loadColumnReplacements with location catalogs", () => {
  it("omits casts and renames for bound output IDs even when retyped", async () => {
    const physicalStreet = _makeColumn({
      id: STREET_ID,
      name: "street_display",
      originalName: "street",
    });
    const latOutput = _makeColumn({
      id: LAT_ID,
      name: "lat_renamed",
      originalName: "latitude",
      detectedDataType: "VARCHAR",
      dataType: "double",
      columnIdx: 1,
    });
    const lngOutput = _makeColumn({
      id: LNG_ID,
      name: "longitude_2",
      originalName: "longitude",
      detectedDataType: "VARCHAR",
      dataType: "double",
      columnIdx: 2,
    });
    const matchOutput = _makeColumn({
      id: MATCH_ID,
      name: "match_label",
      originalName: "location_match",
      detectedDataType: "BIGINT",
      dataType: "varchar",
      columnIdx: 3,
    });

    const loaded = await loadColumnReplacements([DATASET_ID], {
      columns: [physicalStreet, latOutput, lngOutput, matchOutput],
      locations: _makeLocationsCatalog({ binding: _makeLocationBinding() }),
    });
    const physicalOnly = await loadColumnReplacements([DATASET_ID], {
      columns: [physicalStreet],
      locations: NO_DATASET_LOCATIONS,
    });

    expect(columnsGetAllMock).not.toHaveBeenCalled();
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "street", alias: "street_display", dataType: undefined },
    ]);
    expect(loaded.projectionKeyByDatasetId[DATASET_ID]).toBe(
      physicalOnly.projectionKeyByDatasetId[DATASET_ID],
    );
  });

  it("omits casts and renames for bound output IDs on a broken binding", async () => {
    const physicalStreet = _makeColumn({
      id: STREET_ID,
      name: "street_display",
      originalName: "street",
    });
    const latOutput = _makeColumn({
      id: LAT_ID,
      name: "lat_renamed",
      originalName: "latitude",
      detectedDataType: "VARCHAR",
      dataType: "double",
      columnIdx: 1,
    });

    const loaded = await loadColumnReplacements([DATASET_ID], {
      columns: [physicalStreet, latOutput],
      locations: _makeLocationsCatalog({
        binding: _makeLocationBinding(),
        state: "broken",
      }),
    });

    expect(columnsGetAllMock).not.toHaveBeenCalled();
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "street", alias: "street_display", dataType: undefined },
    ]);
  });

  it("keeps casts and renames for a real latitude column on an unbound dataset", async () => {
    const realLatitude = _makeColumn({
      id: LAT_ID,
      name: "sensor_latitude",
      originalName: "latitude",
      detectedDataType: "VARCHAR",
      dataType: "double",
    });

    const loaded = await loadColumnReplacements([DATASET_ID], {
      columns: [realLatitude],
      locations: _makeLocationsCatalog({ state: "unbound" }),
    });

    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      {
        originalName: "latitude",
        alias: "sensor_latitude",
        dataType: "DOUBLE",
      },
    ]);
  });

  it("preserves converted input and kept-copy casts while filtering bound outputs", async () => {
    bindingsGetAllMock.mockResolvedValue([_makeConvertBinding()]);
    const streetColumn = _makeColumn({
      id: STREET_ID,
      name: "street",
      originalName: "street",
      detectedDataType: "VARCHAR",
      dataType: "varchar",
      columnIdx: 0,
    });
    const streetCopy = _makeColumn({
      id: STREET_ORIG_ID,
      name: "street_original",
      originalName: "street",
      detectedDataType: "VARCHAR",
      dataType: "bigint",
      columnIdx: 1,
      dictionaryBindingId: DICT_BINDING_ID,
    });
    const latOutput = _makeColumn({
      id: LAT_ID,
      name: "lat_custom",
      originalName: "latitude",
      detectedDataType: "VARCHAR",
      dataType: "double",
      columnIdx: 2,
    });

    const loaded = await loadColumnReplacements([DATASET_ID], {
      columns: [streetColumn, streetCopy, latOutput],
      locations: _makeLocationsCatalog({ binding: _makeLocationBinding() }),
    });

    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      expect.objectContaining({
        originalName: "street",
        dataType: "BIGINT",
        originalCopyDataType: "BIGINT",
        valueMapping: expect.objectContaining({
          keepsOriginalAs: "street_original",
        }),
      }),
    ]);
  });

  it("returns no replacements without refetching when pre-read columns are undefined", async () => {
    AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [
      _makeColumn({ name: "stale_name", originalName: "street" }),
    ]);

    const loaded = await loadColumnReplacements([DATASET_ID], {
      columns: undefined,
      locations: _makeLocationsCatalog({ state: "unread-settings" }),
    });

    expect(loaded).toEqual({
      replacementsByDatasetId: {},
      projectionKeyByDatasetId: {},
    });
    expect(columnsGetAllMock).not.toHaveBeenCalled();
    expect(bindingsGetAllMock).not.toHaveBeenCalled();
  });
});
