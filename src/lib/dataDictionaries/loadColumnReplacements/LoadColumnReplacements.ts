import {
  isDefined,
  makeBucketRecord,
  makeObjectFromEntries,
  propIsInArray,
  where,
} from "@avandar/utils";
import { isCancelledError } from "@tanstack/react-query";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import {
  getColumnReplacementsFromColumns,
  getProjectionKey,
} from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { Logger } from "@/utils/Logger";
import { refreshWorkbookColumnCache } from "./refreshWorkbookColumnCache";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  ColumnReplacement,
  LoadedColumnReplacements,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";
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
 * converting through a dropped request.
 */
async function _fetchOrCached<Row>(
  options: Readonly<{ queryKey: QueryKey; fetch: () => Promise<Row[]> }>,
): Promise<Row[]> {
  try {
    return await options.fetch();
  } catch (error) {
    const cachedRows = AvaQueryClient.getQueryData<Row[]>(options.queryKey);
    if (cachedRows === undefined) {
      if (isCancelledError(error)) {
        return options.fetch();
      }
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
    strict?: boolean;
  }>,
): Promise<ReadonlyMap<string, ColumnConversion.T>> {
  try {
    const bindings = (await _readConvertBindings(options.datasetIds)).filter(
      propIsInArray("datasetId", options.datasetIds),
    );
    if (bindings.length === 0) {
      return NO_CONVERSIONS;
    }
    const codeLists = await _readLiveCodeLists(bindings);
    // Every column of the datasets, keep-original copies included: a
    // conversion finds its copy's name among them, and relation loading
    // narrows to the loaded subset only after the replacements are built.
    const conversions = ColumnConversion.fromRows({
      bindings,
      codeLists,
      columns: options.columns,
    });
    if (options.strict && conversions.size !== bindings.length) {
      throw new Error(
        "Could not resolve saved workbook dictionary conversions",
      );
    }
    return conversions;
  } catch (error) {
    if (options.strict) {
      throw error;
    }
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
    const queryKey = DatasetColumnClient.QueryKeys.getAll(params);
    const rows = await _fetchOrCached({
      queryKey,
      fetch: () => {
        return DatasetColumnClient.withCache(AvaQueryClient)
          .withFetchQuery()
          .getAll(params);
      },
    });
    return AvaQueryClient.getQueryData<DatasetColumn.T[]>(queryKey) ?? rows;
  } catch (error) {
    Logger.error(
      "Could not read dataset columns; the datasets load with no replacements",
      { error },
    );
    return undefined;
  }
}

function _assertSavedWorkbookCopies({
  columns,
  conversions,
}: {
  columns: readonly DatasetColumn.T[];
  conversions: ReadonlyMap<string, ColumnConversion.T>;
}): void {
  const copyNames = new Set(
    columns.map((column) => {
      return conversions.get(column.id)?.keepsOriginalAs;
    }),
  );
  if (
    columns.some((column) => {
      return (
        column.dictionaryBindingId !== undefined && !copyNames.has(column.name)
      );
    })
  ) {
    throw new Error("Could not resolve saved workbook dictionary copies");
  }
}

/** Builds a saved workbook projection against its actual physical columns. */
async function loadSavedXlsxProjection(options: {
  datasetId: Dataset.Id;
  columns: readonly DatasetColumn.T[];
  physicalColumns: readonly DuckDbColumnSchema[];
}): Promise<ColumnReplacement[]> {
  const conversions = await _readConversions({
    datasetIds: [options.datasetId],
    columns: options.columns,
    strict: true,
  });
  _assertSavedWorkbookCopies({ columns: options.columns, conversions });
  await refreshWorkbookColumnCache({
    datasetId: options.datasetId,
    columns: options.columns,
  });
  return getColumnReplacementsFromColumns({
    columns: options.columns,
    conversions,
    physicalColumns: options.physicalColumns,
  });
}

function _buildReplacements({
  datasetIds,
  columns,
  physicalRows,
  conversions,
}: {
  datasetIds: readonly Dataset.Id[];
  columns: DatasetColumn.T[];
  physicalRows: Array<LocalDataset | undefined>;
  conversions: ReadonlyMap<string, ColumnConversion.T>;
}): LoadedColumnReplacements["replacementsByDatasetId"] {
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  return makeObjectFromEntries(
    datasetIds.map((datasetId, index) => {
      const datasetColumns = columnsByDatasetId[datasetId] ?? [];
      if (physicalRows[index]?.xlsxPhysicalColumns) {
        if (!datasetColumns.length) {
          throw new Error("Could not read saved workbook columns");
        }
        _assertSavedWorkbookCopies({ columns: datasetColumns, conversions });
      }
      return [
        datasetId,
        getColumnReplacementsFromColumns({
          columns: datasetColumns,
          conversions,
          physicalColumns: physicalRows[index]?.xlsxPhysicalColumns,
        }),
      ];
    }),
  );
}

async function _readPhysicalRows(datasetIds: readonly Dataset.Id[]) {
  return AvaDexie.DB.LocalDataset.bulkGet([...datasetIds]).catch(
    (error: unknown) => {
      // No IndexedDB implementation exists in some query runtimes. A local
      // workbook cannot be present there. Other read errors need actual rows.
      if (
        !globalThis.indexedDB &&
        error instanceof Error &&
        (error.name === "MissingAPIError" ||
          Reflect.get(error, "inner")?.name === "MissingAPIError")
      ) {
        return datasetIds.map(() => {
          return undefined;
        });
      }
      return Promise.all(
        datasetIds.map((datasetId) => {
          return AvaDexie.DB.LocalDataset.get(datasetId);
        }),
      );
    },
  );
}

async function _readScopedConversions({
  datasetIds,
  columns,
  physicalRows,
}: {
  datasetIds: readonly Dataset.Id[];
  columns: NonNullable<Awaited<ReturnType<typeof _readColumns>>>;
  physicalRows: Awaited<ReturnType<typeof _readPhysicalRows>>;
}) {
  const strictIds = datasetIds.filter((_, index) => {
    return physicalRows[index]?.xlsxPhysicalColumns !== undefined;
  });
  const looseIds = datasetIds.filter((id) => {
    return !strictIds.includes(id);
  });
  const [strictConversions, looseConversions] = await Promise.all([
    strictIds.length
      ? _readConversions({ datasetIds: strictIds, columns, strict: true })
      : NO_CONVERSIONS,
    looseIds.length
      ? _readConversions({ datasetIds: looseIds, columns })
      : NO_CONVERSIONS,
  ]);
  return new Map([...strictConversions, ...looseConversions]);
}

/**
 * Each dataset's renames, casts, and conversions, and the projection key the
 * queryable tier checks its loaded view against, read from the dataset
 * catalog with the user's own permissions. Used by the query runner before
 * every workspace query that names a dataset. When the columns cannot be
 * read, a typed workbook requires its saved choices before rebuilding a view.
 */
async function loadColumnReplacements(
  datasetIds: readonly Dataset.Id[],
): Promise<LoadedColumnReplacements> {
  if (datasetIds.length === 0) {
    return NO_REPLACEMENTS;
  }
  const physicalRows = await _readPhysicalRows(datasetIds);
  const hasTypedWorkbook = physicalRows.some((row) => {
    return row?.xlsxPhysicalColumns !== undefined;
  });
  const columns = await _readColumns(datasetIds);
  if (columns === undefined) {
    if (hasTypedWorkbook) {
      throw new Error("Could not read saved workbook columns");
    }
    return NO_REPLACEMENTS;
  }
  const conversions = await _readScopedConversions({
    datasetIds,
    columns,
    physicalRows,
  });
  const replacementsByDatasetId = _buildReplacements({
    datasetIds,
    columns,
    physicalRows,
    conversions,
  });
  return {
    replacementsByDatasetId,
    projectionKeyByDatasetId: makeObjectFromEntries(
      Object.entries(replacementsByDatasetId).map(
        ([datasetId, replacements]) => {
          return [datasetId, getProjectionKey(replacements)];
        },
      ),
    ),
  };
}

/**
 * Dataset column replacements and saved workbook projections.
 *
 * `loadColumnReplacements` is used by `queryRunnerRelationLoading`.
 * `loadSavedXlsxProjection` is used by `publishSavedXlsxProjection`.
 */
export const LoadColumnReplacements = {
  /** Builds a saved workbook projection against its actual physical columns. */
  loadSavedXlsxProjection,

  /** Each dataset's renames, casts, and conversions for the query runner. */
  loadColumnReplacements,
};
