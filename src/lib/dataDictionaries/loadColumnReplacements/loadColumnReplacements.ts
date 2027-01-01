import { isDefined, makeBucketRecord, where } from "@avandar/utils";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { NO_DATASET_LOCATIONS } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import {
  getColumnReplacementsFromColumns,
  getProjectionKey,
} from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import { Logger } from "@/utils/Logger";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { LoadedColumnReplacements } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryKey } from "@tanstack/react-query";

const NO_CONVERSIONS: ReadonlyMap<string, ColumnConversion.T> = new Map();

/**
 * No replacements and no projection keys: each dataset loads as its Parquet
 * holds it, and a view already loaded is served as current.
 */
const NO_REPLACEMENTS: LoadedColumnReplacements = {
  replacementsByDatasetId: {},
  projectionKeyByDatasetId: {},
};

/**
 * Reads fresh rows when the cached ones are invalidated or stale, and falls
 * back to the cached rows when that read fails, so a converted dataset keeps
 * converting through a dropped request. A read the server refuses ends
 * location access and is never answered from the cache.
 */
async function _fetchOrCached<Row>(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    queryKey: QueryKey;
    fetch: () => Promise<Row[]>;
  }>,
): Promise<Row[]> {
  try {
    return await LocationReadScope.runRefusableRead({
      datasetIds: options.datasetIds,
      read: options.fetch,
    });
  } catch (error) {
    if (getRefusedReadStatusFromError(error) !== undefined) {
      throw error;
    }
    const cachedRows = AvaQueryClient.getQueryData<Row[]>(options.queryKey);
    if (cachedRows === undefined) {
      throw error;
    }
    return cachedRows;
  }
}

async function _readConvertBindings(
  datasetIds: readonly Dataset.Id[],
): Promise<DictionaryBinding.T[]> {
  const params = {
    where: { dataset_id: { in: [...datasetIds] }, mode: { eq: "convert" } },
  } as const;
  return await _fetchOrCached({
    datasetIds,
    queryKey: DictionaryBindingClient.QueryKeys.getAll(params),
    fetch: () => {
      return DictionaryBindingClient.withCache(AvaQueryClient)
        .withFetchQuery()
        .getAll(params);
    },
  });
}

/** The live code lists the unpinned bindings translate through. */
async function _readLiveCodeLists(
  options: Readonly<{
    bindings: readonly DictionaryBinding.T[];
    datasetIds: readonly Dataset.Id[];
  }>,
): Promise<DataDictionaryCodeList.T[]> {
  const codeListIds = [
    ...new Set(
      options.bindings
        .filter((binding) => {
          return binding.pinnedPairs === undefined;
        })
        .map((binding) => {
          return binding.codeListId;
        })
        .filter(isDefined),
    ),
  ];
  if (codeListIds.length === 0) {
    return [];
  }
  const params = where("id", "in", codeListIds);
  return await _fetchOrCached({
    datasetIds: options.datasetIds,
    queryKey: DataDictionaryCodeListClient.QueryKeys.getAll(params),
    fetch: () => {
      return DataDictionaryCodeListClient.withCache(AvaQueryClient)
        .withFetchQuery()
        .getAll(params);
    },
  });
}

/**
 * Every convert binding's conversion among the datasets, by dataset column
 * id. A read that fails with nothing cached converts nothing and logs, so the
 * query still runs; the projection key then says "unconverted" and the first
 * successful read rebuilds the view.
 */
async function _readConversions(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    columns: readonly DatasetColumn.T[];
  }>,
): Promise<ReadonlyMap<string, ColumnConversion.T>> {
  try {
    const bindings = await _readConvertBindings(options.datasetIds);
    if (bindings.length === 0) {
      return NO_CONVERSIONS;
    }
    const codeLists = await _readLiveCodeLists({
      bindings,
      datasetIds: options.datasetIds,
    });
    // Every column of the datasets, keep-original copies included: a
    // conversion finds its copy's name among them, and relation loading
    // narrows to the loaded subset only after the replacements are built.
    return ColumnConversion.fromRows({
      bindings,
      codeLists,
      columns: options.columns,
    });
  } catch (error) {
    Logger.error(
      "Could not read dictionary conversions; the datasets load unconverted",
      { error },
    );
    return NO_CONVERSIONS;
  }
}

/**
 * Each dataset's renames, casts, and conversions, and the projection key the
 * queryable tier checks its loaded view against, read from the dataset
 * catalog with the user's own permissions. Used by the query runner before
 * every workspace query that names a dataset. When pre-read `catalog` is
 * given, uses its columns directly without refetching and filters bound
 * location output columns by ID before building replacements and keys. When
 * the columns cannot be read, returns no replacements and no keys rather than
 * failing the query.
 */
export async function loadColumnReplacements(
  datasetIds: readonly Dataset.Id[],
  catalog?: Readonly<{
    columns: readonly DatasetColumn.T[] | undefined;
    locations: DatasetLocationsCatalog;
  }>,
): Promise<LoadedColumnReplacements> {
  if (datasetIds.length === 0) {
    return NO_REPLACEMENTS;
  }
  const columns =
    catalog !== undefined
      ? catalog.columns
      : await CatalogReads.readDatasetColumns(datasetIds);
  if (columns === undefined) {
    return NO_REPLACEMENTS;
  }
  const locations = catalog?.locations ?? NO_DATASET_LOCATIONS;
  // Read whole, never narrowed to the columns a query needs, so each
  // conversion sees its keep-original copy.
  const conversions = await _readConversions({ datasetIds, columns });
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  const replacementsByDatasetId = Object.fromEntries(
    datasetIds.map((datasetId) => {
      const storedColumns = getStoredDatasetColumns({
        columns: columnsByDatasetId[datasetId] ?? [],
        binding: locations.bindingByDatasetId[datasetId],
      });
      return [
        datasetId,
        getColumnReplacementsFromColumns(storedColumns, conversions),
      ];
    }),
  );
  return {
    replacementsByDatasetId,
    projectionKeyByDatasetId: Object.fromEntries(
      Object.entries(replacementsByDatasetId).map(
        ([datasetId, replacements]) => {
          return [datasetId, getProjectionKey(replacements)];
        },
      ),
    ),
  };
}
