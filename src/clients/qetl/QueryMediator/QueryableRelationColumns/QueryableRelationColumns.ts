import {
  isFreshAt,
  normalizeColumns,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";

/** The key of a dataset loaded with no renames, casts, or conversions. */
const EMPTY_PROJECTION_KEY = getProjectionKey([]);

const loadedRelationsByDatasetId = new Map<
  string,
  {
    columns: readonly string[] | "all";
    staleAt: number | undefined;
    projectionKey: string | undefined;
    definition: LogicalDefinition | undefined;
  }
>();

type RememberOptions = {
  datasetId: Dataset.Id;
  columns: readonly string[] | "all";
  staleAt: number | undefined;
  projectionKey?: string;
  definition?: LogicalDefinition;
};

function _remember(options: Readonly<RememberOptions>): void {
  loadedRelationsByDatasetId.set(options.datasetId, {
    columns: normalizeColumns(options.columns),
    staleAt: options.staleAt,
    projectionKey: options.projectionKey,
    definition: options.definition,
  });
}

function _forget(datasetId: Dataset.Id): void {
  loadedRelationsByDatasetId.delete(datasetId);
}

function _getColumns(
  datasetId: Dataset.Id,
): readonly string[] | "all" | undefined {
  return loadedRelationsByDatasetId.get(datasetId)?.columns;
}

function _isStale(
  options: Readonly<{ datasetId: Dataset.Id; now: number }>,
): boolean {
  const staleAt = loadedRelationsByDatasetId.get(options.datasetId)?.staleAt;
  return !isFreshAt({ staleAt, now: options.now });
}

function _isProjectionCurrent(
  options: Readonly<{ datasetId: Dataset.Id; projectionKey: string }>,
): boolean {
  const loaded = loadedRelationsByDatasetId.get(options.datasetId);
  if (loaded === undefined) {
    // Loaded outside this recorder, such as by an upload's transcode, which
    // loads the table as stored.
    return options.projectionKey === EMPTY_PROJECTION_KEY;
  }
  return (
    loaded.projectionKey === undefined ||
    loaded.projectionKey === options.projectionKey
  );
}

function _isDefinitionCurrent(
  options: Readonly<{
    datasetId: Dataset.Id;
    definition: LogicalDefinition | undefined;
  }>,
): boolean {
  const { datasetId, definition } = options;
  if (definition === undefined) {
    return true;
  }
  // Loaded outside this recorder, or recorded without a definition: rebuilt
  // once, and recorded with one then.
  const recorded = loadedRelationsByDatasetId.get(datasetId)?.definition;
  return (
    recorded !== undefined &&
    recorded.kind === definition.kind &&
    recorded.text === definition.text
  );
}

function _getEarliestStaleAt(
  datasetIds: readonly string[],
): number | undefined {
  const staleAts = datasetIds.flatMap((datasetId) => {
    const staleAt = loadedRelationsByDatasetId.get(datasetId)?.staleAt;
    return staleAt === undefined ? [] : [staleAt];
  });
  return staleAts.length === 0 ? undefined : Math.min(...staleAts);
}

function _clear(): void {
  loadedRelationsByDatasetId.clear();
}

/**
 * This process's record of each dataset's rows currently loaded into DuckDB:
 * which columns they hold, when they go stale, which projection their view
 * was built with, and which definition a virtual dataset's rows were built
 * from.
 */
export const QueryableRelationColumns = {
  /**
   * Records the column set currently loaded into DuckDB for this dataset,
   * the epoch ms from which those rows are stale (`undefined` for rows that
   * never go stale), the projection key its view was built with
   * (`undefined` for a `stored` session's load, which has no projection), and
   * the definition its rows were built from (`undefined` for a dataset with
   * no defining text).
   */
  remember: _remember,

  /** Drops the recorded column set for this dataset, if any. */
  forget: _forget,

  /**
   * The column set last loaded into DuckDB for this dataset, or `undefined`
   * when this process has not loaded it.
   */
  getColumns: _getColumns,

  /**
   * Whether the rows loaded into DuckDB for this dataset are stale at `now`,
   * in epoch ms. A relation this process did not record never is.
   */
  isStale: _isStale,

  /**
   * Whether this dataset's view was built with `projectionKey`. A view
   * recorded without a key is current. A view this process did not record,
   * such as a table an upload's transcode loaded, holds the dataset as
   * stored, so it is current only while `projectionKey` asks for no renames,
   * casts, or conversions. Otherwise it is rebuilt, so a dataset converted
   * in the session that uploaded it shows the conversion.
   */
  isProjectionCurrent: _isProjectionCurrent,

  /**
   * Whether this dataset's rows were built from `definition`, a virtual
   * dataset's SQL, compared by kind and text. With no `definition` expected,
   * such as for a dataset with no defining text, the rows are current. A view
   * recorded without a definition, or not recorded at all, is out of date
   * once one is expected, so an edited virtual dataset rebuilds its table.
   */
  isDefinitionCurrent: _isDefinitionCurrent,

  /**
   * The earliest epoch ms at which any of these datasets' loaded rows go
   * stale, or `undefined` when none does. A virtual dataset's rows go stale
   * with the rows it was built from.
   */
  getEarliestStaleAt: _getEarliestStaleAt,

  /** Forgets every recorded queryable column set. */
  clear: _clear,
};
