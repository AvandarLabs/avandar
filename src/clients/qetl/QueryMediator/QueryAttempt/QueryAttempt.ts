import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { mergeLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { AcquiredRelationBytes } from "@/clients/qetl/QueryMediator/QueryMediator.types";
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
  /** Acquired bytes to store once the outermost query succeeds. */
  pendingWrites: AcquiredRelationBytes[];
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

function _getPendingColumns(
  options: Readonly<{ attempt: QueryAttempt; datasetId: Dataset.Id }>,
): readonly string[] | "all" {
  const { attempt, datasetId } = options;
  const inherited =
    attempt.parent === undefined
      ? []
      : _getPendingColumns({ attempt: attempt.parent, datasetId });
  return attempt.pendingWrites
    .filter((relation) => {
      return relation.datasetId === datasetId;
    })
    .reduce<readonly string[] | "all">((columns, relation) => {
      return unionColumnSets(columns, relation.columns);
    }, inherited);
}

/**
 * Keeps a query's cache writes, loaded virtual views and source checks together
 * until it succeeds, so a failed or obsolete run commits none of them. Used by
 * the query runner and its relation loading.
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
   * The columns already acquired for a dataset but not stored yet, so another
   * acquisition of it covers them too.
   */
  getPendingColumns: _getPendingColumns,
};
