import { propEq } from "@avandar/utils";
import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { mergeLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type {
  AcquiredRelationBytes,
  NeededColumnsByDatasetId,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { ScopedLocationRead } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { QueryLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";

/**
 * What one run of a query has done and not yet committed. Its collections fill
 * as the run loads relations and its nested queries succeed, and are thrown
 * away with it when the run fails or is retried.
 */
export type QueryAttempt = Readonly<{
  /** The attempt this one materializes a virtual dataset for, if any. */
  parent: QueryAttempt | undefined;
  /** Reads behind the virtual rows used, which must stay current. */
  nestedReads: ScopedLocationRead[];
  /** New virtual rows to store once the outermost query succeeds. */
  pendingWrites: AcquiredRelationBytes[];
  /** The columns the query reads from views loaded before it, by dataset id. */
  servedColumnsByDatasetId: Map<string, readonly string[] | "all">;
  /** Virtual datasets whose loaded view came from this attempt. */
  provisionalDatasetIds: Set<Dataset.Id>;
  /** The location state every read so far agreed on, by dataset id. */
  sourceByDatasetId: Map<string, VirtualLocationSource>;
  /** The verified sources of each virtual dataset materialized here. */
  sourcesByVirtualDatasetId: Map<string, readonly VirtualLocationSource[]>;
}>;

function _create(parent: QueryAttempt | undefined): QueryAttempt {
  return Object.freeze({
    parent,
    nestedReads: [],
    pendingWrites: [],
    servedColumnsByDatasetId: new Map<string, readonly string[] | "all">(),
    provisionalDatasetIds: new Set<Dataset.Id>(),
    sourceByDatasetId: new Map<string, VirtualLocationSource>(),
    sourcesByVirtualDatasetId: new Map<
      string,
      readonly VirtualLocationSource[]
    >(),
  });
}

function _recordSources(
  options: Readonly<{
    attempt: QueryAttempt;
    sources: readonly VirtualLocationSource[];
  }>,
): void {
  const { attempt, sources } = options;
  const agreed = mergeLocationSources([
    ...attempt.sourceByDatasetId.values(),
    ...sources,
  ]);
  agreed.forEach((source) => {
    attempt.sourceByDatasetId.set(source.datasetId, source);
  });
}

type MergeIntoParentOptions = Readonly<{
  attempt: QueryAttempt;
  materializedDatasetId: Dataset.Id | undefined;
  ownRead: ScopedLocationRead;
  parent: QueryAttempt;
  sources: QueryLocationSources;
}>;

function _mergeIntoParent(options: MergeIntoParentOptions): void {
  const { attempt, materializedDatasetId, ownRead, parent, sources } = options;
  _recordSources({
    attempt: parent,
    sources: [...attempt.sourceByDatasetId.values()],
  });
  parent.nestedReads.push(ownRead, ...attempt.nestedReads);
  parent.pendingWrites.push(...attempt.pendingWrites);
  attempt.provisionalDatasetIds.forEach((datasetId) => {
    parent.provisionalDatasetIds.add(datasetId);
  });
  if (materializedDatasetId !== undefined && sources.isVerified) {
    parent.sourcesByVirtualDatasetId.set(
      materializedDatasetId,
      sources.sources,
    );
  }
}

function _recordServedColumns(
  options: Readonly<{
    attempt: QueryAttempt;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
  }>,
): void {
  const { attempt, datasetIds, neededByDatasetId } = options;
  datasetIds.forEach((datasetId) => {
    attempt.servedColumnsByDatasetId.set(
      datasetId,
      neededByDatasetId[datasetId] ?? "all",
    );
  });
}

function _getColumnsToKeep(
  options: Readonly<{ attempt: QueryAttempt; datasetId: Dataset.Id }>,
): readonly string[] | "all" {
  const { attempt, datasetId } = options;
  const inherited =
    attempt.parent === undefined
      ? []
      : _getColumnsToKeep({ attempt: attempt.parent, datasetId });
  return attempt.pendingWrites
    .filter(propEq("datasetId", datasetId))
    .reduce<readonly string[] | "all">(
      (columns, relation) => {
        return unionColumnSets(columns, relation.columns);
      },
      unionColumnSets(
        inherited,
        attempt.servedColumnsByDatasetId.get(datasetId) ?? [],
      ),
    );
}

/**
 * Keeps a query's new virtual rows, loaded virtual views and source checks
 * together until it succeeds, so a failed or obsolete run commits none of them.
 * Used by the query runner and its relation loading.
 */
export const QueryAttempt = {
  /** Starts an attempt, inside `parent` when it materializes a dataset. */
  create: _create,

  /**
   * Adds the location state of datasets this attempt read. Throws
   * `LocationSnapshotObsoleteError` when an earlier read found another.
   */
  recordSources: _recordSources,

  /**
   * Hands a successful nested attempt to the attempt it ran for, which commits
   * or discards it along with its own work.
   */
  mergeIntoParent: _mergeIntoParent,

  /**
   * Notes the columns the query reads from datasets DuckDB already serves, so
   * a nested query that loads one of them again keeps those columns.
   */
  recordServedColumns: _recordServedColumns,

  /**
   * The columns another load of a dataset must also cover: the ones this
   * attempt and the ones around it read from its current view, and the ones
   * they acquired but have not stored yet.
   */
  getColumnsToKeep: _getColumnsToKeep,
};
