import { getIsOnline } from "@avandar/browser-utils";
import { isDefined, makeBucketRecord, where } from "@avandar/utils";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import {
  getColumnReplacementsFromColumns,
  getProjectionKey,
} from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LoadedColumnReplacements } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryKey } from "@tanstack/react-query";

/** Catalog records shared by nested queries within one rebuild execution. */
export type FreshColumnCatalog = {
  columnsByDatasetId: Map<Dataset.Id, DatasetColumn.T[]>;
  bindingsByDatasetId: Map<Dataset.Id, DictionaryBinding.T[]>;
  codeListsById: Map<DataDictionaryCodeList.Id, DataDictionaryCodeList.T>;
};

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
 * converting through a dropped request.
 */
async function _fetchOrCached<Row>(
  options: Readonly<{ queryKey: QueryKey; fetch: () => Promise<Row[]> }>,
): Promise<Row[]> {
  if (getIsOnline() === false) {
    const cachedRows = AvaQueryClient.getQueryData<Row[]>(options.queryKey);
    if (cachedRows !== undefined) {
      return cachedRows;
    }
  }
  try {
    return await options.fetch();
  } catch (error) {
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
  bindings: readonly DictionaryBinding.T[],
): Promise<DataDictionaryCodeList.T[]> {
  const codeListIds = [
    ...new Set(
      bindings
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
    const codeLists = await _readLiveCodeLists(bindings);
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
 * Every column of the datasets, or undefined when they cannot be read, for
 * example offline with nothing cached. Read again once invalidated, like the
 * bindings, so a column converted since then is read with the type it
 * converts to. The failure is logged and the query still runs.
 */
async function _readColumns(
  datasetIds: readonly Dataset.Id[],
): Promise<DatasetColumn.T[] | undefined> {
  const params = where("dataset_id", "in", datasetIds);
  try {
    return await _fetchOrCached({
      queryKey: DatasetColumnClient.QueryKeys.getAll(params),
      fetch: () => {
        return DatasetColumnClient.withCache(AvaQueryClient)
          .withFetchQuery()
          .getAll(params);
      },
    });
  } catch (error) {
    Logger.error(
      "Could not read dataset columns; the datasets load with no replacements",
      { error },
    );
    return undefined;
  }
}

async function _readFreshColumns({
  datasetIds,
  freshCatalog,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  freshCatalog: FreshColumnCatalog;
}>): Promise<DatasetColumn.T[]> {
  const missingIds = datasetIds.filter((id) => {
    return !freshCatalog.columnsByDatasetId.has(id);
  });
  if (missingIds.length > 0) {
    const fetched = await DatasetColumnClient.getAll(
      where("dataset_id", "in", missingIds),
    );
    const buckets = makeBucketRecord(fetched, { key: "datasetId" });
    missingIds.forEach((id) => {
      const columns = buckets[id] ?? [];
      freshCatalog.columnsByDatasetId.set(id, columns);
      if (datasetIds.length > 1 && DatasetColumnClient.QueryKeys?.getAll) {
        AvaQueryClient.setQueryData(
          DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "in", [id])),
          columns,
        );
      }
    });
  }
  const columns = datasetIds.flatMap((id) => {
    return freshCatalog.columnsByDatasetId.get(id) ?? [];
  });
  if (DatasetColumnClient.QueryKeys?.getAll) {
    AvaQueryClient.setQueryData(
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", datasetIds),
      ),
      columns,
    );
  }
  return columns;
}

async function _readFreshConvertBindings({
  datasetIds,
  freshCatalog,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  freshCatalog: FreshColumnCatalog;
}>): Promise<DictionaryBinding.T[]> {
  const filters = (ids: readonly Dataset.Id[]) => {
    return {
      where: { dataset_id: { in: [...ids] }, mode: { eq: "convert" } },
    } as const;
  };
  const missingIds = datasetIds.filter((id) => {
    return !freshCatalog.bindingsByDatasetId.has(id);
  });
  if (missingIds.length > 0) {
    const fetched = await DictionaryBindingClient.getAll(filters(missingIds));
    const buckets = makeBucketRecord(fetched, { key: "datasetId" });
    missingIds.forEach((id) => {
      const bindings = buckets[id] ?? [];
      freshCatalog.bindingsByDatasetId.set(id, bindings);
      if (datasetIds.length > 1 && DictionaryBindingClient.QueryKeys?.getAll) {
        AvaQueryClient.setQueryData(
          DictionaryBindingClient.QueryKeys.getAll(filters([id])),
          bindings,
        );
      }
    });
  }
  const bindings = datasetIds.flatMap((id) => {
    return freshCatalog.bindingsByDatasetId.get(id) ?? [];
  });
  if (DictionaryBindingClient.QueryKeys?.getAll) {
    AvaQueryClient.setQueryData(
      DictionaryBindingClient.QueryKeys.getAll(filters(datasetIds)),
      bindings,
    );
  }
  return bindings;
}

async function _fetchMissingFreshCodeLists({
  ids,
  freshCatalog,
}: Readonly<{
  ids: readonly DataDictionaryCodeList.Id[];
  freshCatalog: FreshColumnCatalog;
}>): Promise<void> {
  const missingIds = ids.filter((id) => {
    return !freshCatalog.codeListsById.has(id);
  });
  if (missingIds.length === 0) {
    return;
  }
  const fetched = await DataDictionaryCodeListClient.getAll(
    where("id", "in", missingIds),
  );
  fetched.forEach((codeList) => {
    freshCatalog.codeListsById.set(codeList.id, codeList);
  });
  if (ids.length > 1 && DataDictionaryCodeListClient.QueryKeys?.getAll) {
    missingIds.forEach((id) => {
      const codeList = freshCatalog.codeListsById.get(id);
      AvaQueryClient.setQueryData(
        DataDictionaryCodeListClient.QueryKeys.getAll(where("id", "in", [id])),
        codeList ? [codeList] : [],
      );
    });
  }
}

async function _readFreshLiveCodeLists({
  bindings,
  freshCatalog,
}: Readonly<{
  bindings: readonly DictionaryBinding.T[];
  freshCatalog: FreshColumnCatalog;
}>): Promise<DataDictionaryCodeList.T[]> {
  const ids = [
    ...new Set(
      bindings
        .filter((binding) => {
          return binding.pinnedPairs === undefined;
        })
        .map((binding) => {
          return binding.codeListId;
        })
        .filter(isDefined),
    ),
  ];
  if (ids.length === 0) {
    return [];
  }
  await _fetchMissingFreshCodeLists({ ids, freshCatalog });
  const codeLists = ids.flatMap((id) => {
    const codeList = freshCatalog.codeListsById.get(id);
    return codeList ? [codeList] : [];
  });
  if (DataDictionaryCodeListClient.QueryKeys?.getAll) {
    AvaQueryClient.setQueryData(
      DataDictionaryCodeListClient.QueryKeys.getAll(where("id", "in", ids)),
      codeLists,
    );
  }
  return codeLists;
}

function _buildLoadedColumnReplacements({
  datasetIds,
  columns,
  conversions,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  columns: readonly DatasetColumn.T[];
  conversions: ReadonlyMap<string, ColumnConversion.T>;
}>): LoadedColumnReplacements {
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  const replacementsByDatasetId = Object.fromEntries(
    datasetIds.map((datasetId) => {
      return [
        datasetId,
        getColumnReplacementsFromColumns(
          columnsByDatasetId[datasetId] ?? [],
          conversions,
        ),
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

/** Creates an empty per-rebuild catalog cache shared across nested reads. */
export function createFreshColumnCatalog(): FreshColumnCatalog {
  return {
    columnsByDatasetId: new Map(),
    bindingsByDatasetId: new Map(),
    codeListsById: new Map(),
  };
}

/**
 * Loads catalog projections for workspace queries, including column
 * conversions. Rebuilds share direct catalog reads and propagate catalog
 * errors. Ordinary queries use cached records offline and cached fallback
 * values on read errors.
 */
export async function loadColumnReplacements(
  datasetIds: readonly Dataset.Id[],
  options?: Readonly<{ freshCatalog?: FreshColumnCatalog }>,
): Promise<LoadedColumnReplacements> {
  if (datasetIds.length === 0) {
    return NO_REPLACEMENTS;
  }
  const freshCatalog = options?.freshCatalog;
  const columns = freshCatalog
    ? await _readFreshColumns({ datasetIds, freshCatalog })
    : await _readColumns(datasetIds);
  if (columns === undefined) {
    return NO_REPLACEMENTS;
  }
  // Read whole, never narrowed to the columns a query needs, so each
  // conversion sees its keep-original copy.
  const bindings = freshCatalog
    ? await _readFreshConvertBindings({ datasetIds, freshCatalog })
    : undefined;
  const conversions =
    freshCatalog && bindings
      ? ColumnConversion.fromRows({
          columns,
          bindings,
          codeLists: await _readFreshLiveCodeLists({ bindings, freshCatalog }),
        })
      : await _readConversions({ datasetIds, columns });
  return _buildLoadedColumnReplacements({ datasetIds, columns, conversions });
}
